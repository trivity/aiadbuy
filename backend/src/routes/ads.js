const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { generateAds } = require('../agents/adAgent');
const { sendApprovalEmail } = require('../services/emailService');
const { deployAdToMeta } = require('../services/metaService');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

// POST /api/ads/generate
router.post('/generate', authenticate, async (req, res) => {
  const { campaign_id } = req.body;

  if (!campaign_id) {
    return res.status(400).json({ error: 'campaign_id is required' });
  }

  try {
    // Get campaign settings
    const campaignResult = await db.query(
      'SELECT * FROM campaign_settings WHERE id = $1 AND user_id = $2',
      [campaign_id, req.user.id]
    );

    if (campaignResult.rows.length === 0) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const campaign = campaignResult.rows[0];

    // Get user's API keys
    const keysResult = await db.query('SELECT * FROM api_keys WHERE user_id = $1', [req.user.id]);
    if (keysResult.rows.length === 0) {
      return res.status(400).json({ error: 'Please configure your API keys first' });
    }

    const apiKeys = keysResult.rows[0];

    // Get competitor data
    const competitorResult = await db.query(
      'SELECT * FROM ad_library_competitors WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );

    // Get user's top-performing ads for context
    const performingAds = await db.query(
      `SELECT ga.* FROM generated_ads ga
       JOIN performance_logs pl ON pl.ad_id = ga.id
       WHERE ga.user_id = $1 AND ga.status = 'deployed'
       ORDER BY pl.ctr DESC LIMIT 5`,
      [req.user.id]
    );

    // Generate ads using AI
    res.json({ message: 'Ad generation started', status: 'processing' });

    // Run generation in background
    generateAds({
      campaign,
      user: req.user,
      apiKeys,
      competitors: competitorResult.rows,
      topPerformers: performingAds.rows,
    }).then(async (generatedAds) => {
      for (const adData of generatedAds) {
        // Save generated ad to DB
        const adResult = await db.query(
          `INSERT INTO generated_ads
            (user_id, campaign_id, ad_copy, headline, image_url, cta_button, target_audience, estimated_daily_budget, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING *`,
          [req.user.id, campaign_id, adData.ad_copy, adData.headline,
           adData.image_url || null, adData.cta_button, JSON.stringify(adData.target_audience),
           campaign.daily_spend_cap, campaign.auto_deploy ? 'approved' : 'pending_approval']
        );

        const ad = adResult.rows[0];

        if (campaign.auto_deploy) {
          // Deploy immediately
          await deployAdToMeta(ad, apiKeys, campaign);
        } else if (campaign.approval_required) {
          // Send approval email
          const token = crypto.randomBytes(32).toString('hex');
          const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

          await db.query(
            `INSERT INTO approval_workflows (user_id, ad_id, approver_email, approval_token, expires_at)
             VALUES ($1, $2, $3, $4, $5)`,
            [req.user.id, ad.id, req.user.email, token, expiresAt]
          );

          await db.query(
            'UPDATE generated_ads SET approval_sent_at = NOW() WHERE id = $1',
            [ad.id]
          );

          await sendApprovalEmail({
            to: req.user.email,
            userName: req.user.company_name || req.user.email,
            campaignName: campaign.campaign_name,
            ad,
            token,
          });
        }
      }
    }).catch(console.error);

  } catch (error) {
    console.error('Generate ads error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/ads/pending-approval
router.get('/pending-approval', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT ga.*, cs.campaign_name,
              aw.approval_token, aw.sent_at as approval_sent_at, aw.expires_at
       FROM generated_ads ga
       LEFT JOIN campaign_settings cs ON ga.campaign_id = cs.id
       LEFT JOIN approval_workflows aw ON aw.ad_id = ga.id AND aw.status = 'pending'
       WHERE ga.user_id = $1 AND ga.status = 'pending_approval'
       ORDER BY ga.created_at DESC`,
      [req.user.id]
    );
    res.json({ ads: result.rows });
  } catch (error) {
    console.error('Get pending ads error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/ads/deployed
router.get('/deployed', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT ga.*, cs.campaign_name,
              pl.cpc, pl.ctr, pl.impressions, pl.clicks, pl.spend, pl.logged_at as last_checked
       FROM generated_ads ga
       LEFT JOIN campaign_settings cs ON ga.campaign_id = cs.id
       LEFT JOIN LATERAL (
         SELECT * FROM performance_logs WHERE ad_id = ga.id ORDER BY logged_at DESC LIMIT 1
       ) pl ON true
       WHERE ga.user_id = $1 AND ga.status IN ('deployed', 'paused')
       ORDER BY ga.deployed_at DESC`,
      [req.user.id]
    );
    res.json({ ads: result.rows });
  } catch (error) {
    console.error('Get deployed ads error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/ads/:id/approve (authenticated - from dashboard)
router.post('/:id/approve', authenticate, async (req, res) => {
  try {
    const adResult = await db.query(
      "SELECT * FROM generated_ads WHERE id = $1 AND user_id = $2 AND status = 'pending_approval'",
      [req.params.id, req.user.id]
    );

    if (adResult.rows.length === 0) {
      return res.status(404).json({ error: 'Ad not found or not pending approval' });
    }

    const ad = adResult.rows[0];

    // Get campaign and API keys
    const [campaignResult, keysResult] = await Promise.all([
      db.query('SELECT * FROM campaign_settings WHERE id = $1', [ad.campaign_id]),
      db.query('SELECT * FROM api_keys WHERE user_id = $1', [req.user.id]),
    ]);

    await db.query(
      "UPDATE generated_ads SET status = 'approved', approved_at = NOW() WHERE id = $1",
      [ad.id]
    );

    await db.query(
      "UPDATE approval_workflows SET status = 'approved', responded_at = NOW() WHERE ad_id = $1",
      [ad.id]
    );

    // Deploy to Meta
    if (keysResult.rows.length > 0 && campaignResult.rows.length > 0) {
      deployAdToMeta(ad, keysResult.rows[0], campaignResult.rows[0]).catch(console.error);
    }

    res.json({ message: 'Ad approved and deployment initiated' });
  } catch (error) {
    console.error('Approve ad error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/ads/:id/reject (authenticated - from dashboard)
router.post('/:id/reject', authenticate, async (req, res) => {
  const { reason } = req.body;

  try {
    const adResult = await db.query(
      "SELECT * FROM generated_ads WHERE id = $1 AND user_id = $2 AND status = 'pending_approval'",
      [req.params.id, req.user.id]
    );

    if (adResult.rows.length === 0) {
      return res.status(404).json({ error: 'Ad not found or not pending approval' });
    }

    await db.query(
      "UPDATE generated_ads SET status = 'rejected' WHERE id = $1",
      [req.params.id]
    );

    await db.query(
      "UPDATE approval_workflows SET status = 'rejected', responded_at = NOW(), response_reason = $2 WHERE ad_id = $1",
      [req.params.id, reason || null]
    );

    res.json({ message: 'Ad rejected' });
  } catch (error) {
    console.error('Reject ad error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/ads/:id/pause
router.put('/:id/pause', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      "UPDATE generated_ads SET status = 'paused' WHERE id = $1 AND user_id = $2 AND status = 'deployed' RETURNING id",
      [req.params.id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Deployed ad not found' });
    }

    // TODO: Also pause in Meta via API
    res.json({ message: 'Ad paused successfully' });
  } catch (error) {
    console.error('Pause ad error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
