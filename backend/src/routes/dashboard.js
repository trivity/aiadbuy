const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');

// GET /api/dashboard
router.get('/', authenticate, async (req, res) => {
  try {
    const [campaigns, pendingAds, deployedAds, recentPerformance] = await Promise.all([
      db.query('SELECT COUNT(*) FROM campaign_settings WHERE user_id = $1 AND is_active = true', [req.user.id]),
      db.query("SELECT COUNT(*) FROM generated_ads WHERE user_id = $1 AND status = 'pending_approval'", [req.user.id]),
      db.query("SELECT COUNT(*) FROM generated_ads WHERE user_id = $1 AND status = 'deployed'", [req.user.id]),
      db.query(
        `SELECT ga.id, ga.headline, ga.status, ga.created_at,
                cs.campaign_name,
                pl.cpc, pl.ctr, pl.impressions, pl.spend
         FROM generated_ads ga
         LEFT JOIN campaign_settings cs ON ga.campaign_id = cs.id
         LEFT JOIN LATERAL (
           SELECT cpc, ctr, impressions, spend FROM performance_logs
           WHERE ad_id = ga.id ORDER BY logged_at DESC LIMIT 1
         ) pl ON true
         WHERE ga.user_id = $1
         ORDER BY ga.created_at DESC LIMIT 10`,
        [req.user.id]
      ),
    ]);

    // Total spend this month
    const spendResult = await db.query(
      `SELECT COALESCE(SUM(pl.spend), 0) as total_spend
       FROM performance_logs pl
       JOIN generated_ads ga ON pl.ad_id = ga.id
       WHERE ga.user_id = $1
         AND pl.logged_at >= date_trunc('month', NOW())`,
      [req.user.id]
    );

    res.json({
      stats: {
        active_campaigns: parseInt(campaigns.rows[0].count),
        pending_approvals: parseInt(pendingAds.rows[0].count),
        deployed_ads: parseInt(deployedAds.rows[0].count),
        monthly_spend: parseFloat(spendResult.rows[0].total_spend),
      },
      recent_ads: recentPerformance.rows,
      user: req.user,
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
