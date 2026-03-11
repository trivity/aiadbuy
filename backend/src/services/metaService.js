const axios = require('axios');
const db = require('../db');

const META_API_BASE = 'https://graph.facebook.com/v19.0';

/**
 * Fetch competitor ads from Facebook Ad Library
 */
async function fetchCompetitorAds({ accessToken, keywords, country = 'US', limit = 20 }) {
  if (!accessToken) {
    console.log('No Meta access token - skipping competitor ad fetch');
    return [];
  }

  try {
    const response = await axios.get(`${META_API_BASE}/ads_archive`, {
      params: {
        access_token: accessToken,
        search_terms: keywords.join(' '),
        ad_reached_countries: country,
        ad_type: 'ALL',
        fields: 'id,ad_creative_body,ad_creative_link_caption,ad_creative_link_description,ad_creative_link_title,ad_snapshot_url,impressions,reach',
        limit,
      },
    });

    return (response.data.data || []).map(ad => ({
      competitor_ad_id: ad.id,
      ad_copy: ad.ad_creative_body || ad.ad_creative_link_description || '',
      headline: ad.ad_creative_link_title || '',
      image_url: ad.ad_snapshot_url || null,
      impressions: ad.impressions ? parseInt(ad.impressions.lower_bound) : 0,
      estimated_reach: ad.reach ? parseInt(ad.reach.lower_bound) : 0,
    }));
  } catch (error) {
    console.error('Meta Ad Library fetch error:', error.response?.data || error.message);
    return [];
  }
}

/**
 * Deploy an ad to Meta Ads Manager
 */
async function deployAdToMeta(ad, apiKeys, campaign) {
  const { meta_api_key, meta_ad_account_id } = apiKeys;

  if (!meta_api_key || !meta_ad_account_id) {
    console.log('Meta API credentials not configured - skipping deployment');
    await db.query(
      "UPDATE generated_ads SET status = 'deployed', deployed_at = NOW(), meta_ad_id = $2 WHERE id = $1",
      [ad.id, 'DEMO_' + ad.id.substring(0, 8)]
    );
    return { success: true, meta_ad_id: 'DEMO_' + ad.id.substring(0, 8), demo: true };
  }

  try {
    const adAccountId = meta_ad_account_id.startsWith('act_')
      ? meta_ad_account_id
      : `act_${meta_ad_account_id}`;

    // Step 1: Create campaign
    const campaignResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/campaigns`,
      {
        name: campaign.campaign_name + ' - ' + new Date().toISOString().split('T')[0],
        objective: 'OUTCOME_TRAFFIC',
        status: 'ACTIVE',
        special_ad_categories: [],
        access_token: meta_api_key,
      }
    );
    const metaCampaignId = campaignResponse.data.id;

    // Step 2: Create ad set
    const audience = ad.target_audience || {};
    const adSetResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/adsets`,
      {
        name: ad.headline + ' - Ad Set',
        campaign_id: metaCampaignId,
        daily_budget: Math.round((campaign.daily_spend_cap || 20) * 100), // cents
        billing_event: 'IMPRESSIONS',
        optimization_goal: 'LINK_CLICKS',
        status: 'ACTIVE',
        targeting: {
          age_min: audience.age_min || 18,
          age_max: audience.age_max || 65,
          geo_locations: { countries: ['US'] },
          interests: (audience.interests || []).map(i => ({ name: i })),
        },
        access_token: meta_api_key,
      }
    );
    const adSetId = adSetResponse.data.id;

    // Step 3: Create ad creative
    const creativeResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/adcreatives`,
      {
        name: ad.headline + ' Creative',
        object_story_spec: {
          page_id: audience.page_id || adAccountId,
          link_data: {
            message: ad.ad_copy,
            link: process.env.FRONTEND_URL || 'https://example.com',
            name: ad.headline,
            call_to_action: {
              type: ctaToMetaType(ad.cta_button),
            },
          },
        },
        access_token: meta_api_key,
      }
    );
    const creativeId = creativeResponse.data.id;

    // Step 4: Create ad
    const adResponse = await axios.post(
      `${META_API_BASE}/${adAccountId}/ads`,
      {
        name: ad.headline,
        adset_id: adSetId,
        creative: { creative_id: creativeId },
        status: 'ACTIVE',
        access_token: meta_api_key,
      }
    );

    const metaAdId = adResponse.data.id;

    // Update DB
    await db.query(
      "UPDATE generated_ads SET status = 'deployed', deployed_at = NOW(), meta_ad_id = $2 WHERE id = $1",
      [ad.id, metaAdId]
    );

    return { success: true, meta_ad_id: metaAdId };
  } catch (error) {
    console.error('Meta deployment error:', error.response?.data || error.message);

    // Mark as deployment failed but approved
    await db.query(
      "UPDATE generated_ads SET status = 'approved' WHERE id = $1",
      [ad.id]
    );

    throw error;
  }
}

/**
 * Fetch ad performance metrics from Meta
 */
async function fetchAdPerformance(metaAdId, accessToken) {
  if (!accessToken || !metaAdId || metaAdId.startsWith('DEMO_')) {
    // Return mock data for demo mode
    return {
      impressions: Math.floor(Math.random() * 10000) + 500,
      clicks: Math.floor(Math.random() * 500) + 10,
      spend: parseFloat((Math.random() * 50 + 5).toFixed(2)),
      cpc: parseFloat((Math.random() * 3 + 0.5).toFixed(2)),
      ctr: parseFloat((Math.random() * 0.05).toFixed(4)),
      conversions: Math.floor(Math.random() * 20),
    };
  }

  try {
    const response = await axios.get(`${META_API_BASE}/${metaAdId}/insights`, {
      params: {
        access_token: accessToken,
        fields: 'impressions,clicks,spend,cpc,ctr,actions',
        date_preset: 'today',
      },
    });

    const data = response.data.data[0] || {};
    return {
      impressions: parseInt(data.impressions || 0),
      clicks: parseInt(data.clicks || 0),
      spend: parseFloat(data.spend || 0),
      cpc: parseFloat(data.cpc || 0),
      ctr: parseFloat(data.ctr || 0),
      conversions: parseInt((data.actions || []).find(a => a.action_type === 'purchase')?.value || 0),
    };
  } catch (error) {
    console.error('Meta performance fetch error:', error.response?.data || error.message);
    return null;
  }
}

function ctaToMetaType(cta) {
  const map = {
    'Shop Now': 'SHOP_NOW',
    'Learn More': 'LEARN_MORE',
    'Get Started': 'GET_STARTED',
    'Sign Up': 'SIGN_UP',
    'Try Free': 'TRY_IT',
    'Book Now': 'BOOK_NOW',
    'Buy Now': 'BUY_NOW',
    'Subscribe': 'SUBSCRIBE',
  };
  return map[cta] || 'LEARN_MORE';
}

module.exports = { fetchCompetitorAds, deployAdToMeta, fetchAdPerformance };
