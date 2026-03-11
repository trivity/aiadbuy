const cron = require('node-cron');
const db = require('../db');
const { fetchAdPerformance } = require('./metaService');
const { sendPerformanceAlert } = require('./emailService');
const { checkPerformanceGuardrails } = require('../agents/adAgent');

/**
 * Runs every 6 hours to check all deployed ads
 */
function startMonitoring() {
  cron.schedule('0 */6 * * *', async () => {
    console.log('[Monitoring] Running performance check...');
    await checkAllDeployedAds();
  });

  // Also run weekly report on Mondays at 9am
  cron.schedule('0 9 * * 1', async () => {
    console.log('[Monitoring] Generating weekly performance reports...');
    await generateWeeklyReports();
  });

  console.log('[Monitoring] Service started - checking every 6 hours');
}

async function checkAllDeployedAds() {
  try {
    const result = await db.query(
      `SELECT ga.*, cs.daily_spend_cap, cs.pause_if_cpc_exceeds, cs.min_performance_threshold,
              ak.meta_api_key, u.email
       FROM generated_ads ga
       JOIN campaign_settings cs ON ga.campaign_id = cs.id
       JOIN api_keys ak ON ak.user_id = ga.user_id
       JOIN users u ON u.id = ga.user_id
       WHERE ga.status = 'deployed'`
    );

    for (const ad of result.rows) {
      try {
        const metrics = await fetchAdPerformance(ad.meta_ad_id, ad.meta_api_key);
        if (!metrics) continue;

        // Log performance
        await db.query(
          `INSERT INTO performance_logs (ad_id, user_id, cpc, ctr, impressions, clicks, spend)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [ad.id, ad.user_id, metrics.cpc, metrics.ctr, metrics.impressions, metrics.clicks, metrics.spend]
        );

        // Update ad performance_data
        await db.query(
          'UPDATE generated_ads SET performance_data = $2 WHERE id = $1',
          [ad.id, JSON.stringify(metrics)]
        );

        // Check guardrails
        const campaign = {
          daily_spend_cap: ad.daily_spend_cap,
          pause_if_cpc_exceeds: ad.pause_if_cpc_exceeds,
          min_performance_threshold: ad.min_performance_threshold,
        };

        const alerts = await checkPerformanceGuardrails(ad, campaign, metrics);

        for (const alert of alerts) {
          if (alert.action === 'pause') {
            await db.query(
              "UPDATE generated_ads SET status = 'paused' WHERE id = $1",
              [ad.id]
            );
          }

          await sendPerformanceAlert({
            to: ad.email,
            adId: ad.id,
            campaignName: ad.campaign_name || 'Your Campaign',
            alert,
          });
        }
      } catch (adError) {
        console.error(`[Monitoring] Error checking ad ${ad.id}:`, adError.message);
      }
    }

    console.log(`[Monitoring] Checked ${result.rows.length} deployed ads`);
  } catch (error) {
    console.error('[Monitoring] Error in performance check:', error);
  }
}

async function generateWeeklyReports() {
  try {
    const result = await db.query('SELECT id, email FROM users');

    for (const user of result.rows) {
      const report = await db.query(
        `SELECT
           COUNT(DISTINCT ga.id) as total_ads,
           COUNT(DISTINCT CASE WHEN ga.status = 'deployed' THEN ga.id END) as deployed_ads,
           COALESCE(SUM(pl.spend), 0) as total_spend,
           COALESCE(AVG(pl.ctr), 0) as avg_ctr,
           COALESCE(AVG(pl.cpc), 0) as avg_cpc,
           COALESCE(SUM(pl.impressions), 0) as total_impressions
         FROM generated_ads ga
         LEFT JOIN performance_logs pl ON pl.ad_id = ga.id
           AND pl.logged_at >= NOW() - INTERVAL '7 days'
         WHERE ga.user_id = $1`,
        [user.id]
      );

      const stats = report.rows[0];
      console.log(`[Weekly Report] User ${user.email}: ${JSON.stringify(stats)}`);
      // TODO: Send weekly report email
    }
  } catch (error) {
    console.error('[Monitoring] Error generating weekly reports:', error);
  }
}

module.exports = { startMonitoring, checkAllDeployedAds };
