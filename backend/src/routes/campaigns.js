const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const db = require('../db');
const { authenticate } = require('../middleware/auth');

// GET /api/campaigns
router.get('/', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM campaign_settings WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ campaigns: result.rows });
  } catch (error) {
    console.error('Get campaigns error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/campaigns/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM campaign_settings WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    res.json({ campaign: result.rows[0] });
  } catch (error) {
    console.error('Get campaign error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/campaigns
router.post('/',
  authenticate,
  [
    body('campaign_name').trim().notEmpty(),
    body('daily_spend_cap').optional().isFloat({ min: 0 }),
    body('min_performance_threshold').optional().isFloat({ min: 0 }),
    body('pause_if_cpc_exceeds').optional().isFloat({ min: 0 }),
    body('approval_required').optional().isBoolean(),
    body('auto_deploy').optional().isBoolean(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      campaign_name,
      daily_spend_cap = 50.00,
      min_performance_threshold = 1.0,
      pause_if_cpc_exceeds = 5.00,
      approval_required = true,
      auto_deploy = false,
      target_audience,
      competitor_keywords,
    } = req.body;

    // Check campaign limits based on subscription
    const tierLimits = { starter: 1, pro: 5, enterprise: -1 };
    const limit = tierLimits[req.user.subscription_tier] || 1;

    if (limit !== -1) {
      const countResult = await db.query(
        'SELECT COUNT(*) FROM campaign_settings WHERE user_id = $1 AND is_active = true',
        [req.user.id]
      );
      if (parseInt(countResult.rows[0].count) >= limit) {
        return res.status(403).json({
          error: `Your ${req.user.subscription_tier} plan allows a maximum of ${limit} active campaign(s). Upgrade to create more.`
        });
      }
    }

    try {
      const result = await db.query(
        `INSERT INTO campaign_settings
          (user_id, campaign_name, daily_spend_cap, min_performance_threshold, pause_if_cpc_exceeds, approval_required, auto_deploy, target_audience, competitor_keywords)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [req.user.id, campaign_name, daily_spend_cap, min_performance_threshold,
         pause_if_cpc_exceeds, approval_required, auto_deploy,
         target_audience ? JSON.stringify(target_audience) : null,
         competitor_keywords || null]
      );
      res.status(201).json({ campaign: result.rows[0] });
    } catch (error) {
      console.error('Create campaign error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// PUT /api/campaigns/:id
router.put('/:id', authenticate, async (req, res) => {
  const allowed = ['campaign_name', 'daily_spend_cap', 'min_performance_threshold',
    'pause_if_cpc_exceeds', 'approval_required', 'auto_deploy', 'target_audience',
    'competitor_keywords', 'is_active'];

  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  try {
    const existing = await db.query(
      'SELECT id FROM campaign_settings WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const setClause = Object.keys(updates)
      .map((key, i) => `${key} = $${i + 3}`)
      .join(', ');
    const values = [req.params.id, req.user.id, ...Object.values(updates)];

    const result = await db.query(
      `UPDATE campaign_settings SET ${setClause}, updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING *`,
      values
    );
    res.json({ campaign: result.rows[0] });
  } catch (error) {
    console.error('Update campaign error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/campaigns/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      'DELETE FROM campaign_settings WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Campaign not found' });
    }
    res.json({ message: 'Campaign deleted successfully' });
  } catch (error) {
    console.error('Delete campaign error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
