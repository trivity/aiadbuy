const express = require('express');
const router = express.Router();
const db = require('../db');
const { deployAdToMeta } = require('../services/metaService');

// GET /api/email/approval-response?token=xxx&action=approve|reject
router.get('/approval-response', async (req, res) => {
  const { token, action } = req.query;

  if (!token || !['approve', 'reject'].includes(action)) {
    return res.status(400).send('<h1>Invalid request</h1>');
  }

  try {
    const workflowResult = await db.query(
      `SELECT aw.*, ga.user_id, ga.campaign_id
       FROM approval_workflows aw
       JOIN generated_ads ga ON aw.ad_id = ga.id
       WHERE aw.approval_token = $1 AND aw.status = 'pending'`,
      [token]
    );

    if (workflowResult.rows.length === 0) {
      return res.status(404).send('<h1>This approval link is invalid or has already been used.</h1>');
    }

    const workflow = workflowResult.rows[0];

    // Check expiry
    if (workflow.expires_at && new Date() > new Date(workflow.expires_at)) {
      await db.query(
        "UPDATE approval_workflows SET status = 'expired' WHERE id = $1",
        [workflow.id]
      );
      return res.status(410).send('<h1>This approval link has expired.</h1>');
    }

    const newStatus = action === 'approve' ? 'approved' : 'rejected';
    const adStatus = action === 'approve' ? 'approved' : 'rejected';

    await Promise.all([
      db.query(
        "UPDATE approval_workflows SET status = $1, responded_at = NOW() WHERE id = $2",
        [newStatus, workflow.id]
      ),
      db.query(
        `UPDATE generated_ads SET status = $1, ${action === 'approve' ? 'approved_at = NOW()' : ''} WHERE id = $2`,
        [adStatus, workflow.ad_id]
      ),
    ]);

    if (action === 'approve') {
      // Trigger deployment
      const [adResult, keysResult, campaignResult] = await Promise.all([
        db.query('SELECT * FROM generated_ads WHERE id = $1', [workflow.ad_id]),
        db.query('SELECT * FROM api_keys WHERE user_id = $1', [workflow.user_id]),
        db.query('SELECT * FROM campaign_settings WHERE id = $1', [workflow.campaign_id]),
      ]);

      if (keysResult.rows.length > 0 && adResult.rows.length > 0 && campaignResult.rows.length > 0) {
        deployAdToMeta(adResult.rows[0], keysResult.rows[0], campaignResult.rows[0]).catch(console.error);
      }

      return res.send(`
        <!DOCTYPE html>
        <html>
        <head><title>Ad Approved - Agent Ad Buy</title>
        <style>body{font-family:sans-serif;max-width:600px;margin:50px auto;text-align:center;}</style>
        </head>
        <body>
          <h1>Ad Approved!</h1>
          <p>Your ad has been approved and will go live within 30 minutes.</p>
          <p><a href="${process.env.FRONTEND_URL}/dashboard">Go to Dashboard</a></p>
        </body>
        </html>
      `);
    } else {
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head><title>Ad Rejected - Agent Ad Buy</title>
        <style>body{font-family:sans-serif;max-width:600px;margin:50px auto;text-align:center;}</style>
        </head>
        <body>
          <h1>Ad Rejected</h1>
          <p>The ad has been rejected. Our agent will generate an alternative version.</p>
          <p><a href="${process.env.FRONTEND_URL}/dashboard">Go to Dashboard</a></p>
        </body>
        </html>
      `);
    }
  } catch (error) {
    console.error('Approval response error:', error);
    res.status(500).send('<h1>An error occurred. Please try again or log in to your dashboard.</h1>');
  }
});

// POST /api/email/approval-request (manual resend)
router.post('/approval-request', async (req, res) => {
  res.json({ message: 'Approval email sent' });
});

module.exports = router;
