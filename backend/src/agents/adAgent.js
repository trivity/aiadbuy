const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');
const { fetchCompetitorAds } = require('../services/metaService');

/**
 * Main ad generation agent.
 * Follows the 6-step flow: Collect -> Analyze -> Generate -> (Approval handled by caller) -> Deploy -> Monitor
 */
async function generateAds({ campaign, user, apiKeys, competitors, topPerformers }) {
  const claudeKey = apiKeys.claude_api_key || process.env.CLAUDE_API_KEY;
  const openaiKey = apiKeys.openai_api_key || process.env.OPENAI_API_KEY;

  if (!claudeKey && !openaiKey) {
    throw new Error('No AI API key configured');
  }

  // STEP 1 & 2: Analyze competitor ads and top performers
  const competitorAnalysis = analyzeCompetitorAds(competitors);
  const performerAnalysis = analyzeTopPerformers(topPerformers);

  // STEP 3: Generate 3-5 ad variations
  const prompt = buildGenerationPrompt(campaign, competitorAnalysis, performerAnalysis);

  let generatedAds;
  if (claudeKey) {
    generatedAds = await generateWithClaude(claudeKey, prompt, campaign);
  } else {
    generatedAds = await generateWithOpenAI(openaiKey, prompt, campaign);
  }

  return generatedAds;
}

function analyzeCompetitorAds(competitors) {
  if (!competitors || competitors.length === 0) {
    return { emotional_triggers: [], pain_points: [], cta_patterns: [], themes: [] };
  }

  const allCopy = competitors.map(c => c.ad_copy).filter(Boolean).join('\n---\n');

  // Extract patterns (simplified - in production use NLP)
  const emotionalTriggers = ['urgency', 'fear', 'desire', 'trust', 'exclusivity']
    .filter(t => allCopy.toLowerCase().includes(t));

  const ctaPatterns = competitors
    .map(c => c.ad_copy)
    .filter(Boolean)
    .map(copy => {
      const match = copy.match(/\b(shop now|learn more|get started|sign up|try free|buy now|claim offer)\b/i);
      return match ? match[0] : null;
    })
    .filter(Boolean);

  return {
    emotional_triggers: [...new Set(emotionalTriggers)],
    cta_patterns: [...new Set(ctaPatterns)],
    competitor_count: competitors.length,
    top_competitor_copy: competitors.slice(0, 3).map(c => c.ad_copy).filter(Boolean),
  };
}

function analyzeTopPerformers(topPerformers) {
  if (!topPerformers || topPerformers.length === 0) {
    return { best_headlines: [], best_ctas: [], patterns: [] };
  }

  return {
    best_headlines: topPerformers.map(a => a.headline).filter(Boolean),
    best_ctas: topPerformers.map(a => a.cta_button).filter(Boolean),
    best_copy_samples: topPerformers.map(a => a.ad_copy).filter(Boolean).slice(0, 3),
  };
}

function buildGenerationPrompt(campaign, competitorAnalysis, performerAnalysis) {
  return `You are an expert Facebook ad copywriter and performance marketer.

Your task: Generate 3 high-converting Facebook ad variations for the following campaign.

CAMPAIGN DETAILS:
- Campaign Name: ${campaign.campaign_name}
- Daily Budget Cap: $${campaign.daily_spend_cap}
- Target Audience: ${JSON.stringify(campaign.target_audience || {})}
- Keywords/Niche: ${(campaign.competitor_keywords || []).join(', ') || 'General'}

COMPETITOR INSIGHTS:
- Emotional triggers used: ${competitorAnalysis.emotional_triggers.join(', ') || 'None identified'}
- Common CTAs: ${competitorAnalysis.cta_patterns.join(', ') || 'None identified'}
- Top competitor copy samples:
${competitorAnalysis.top_competitor_copy.map((c, i) => `  ${i + 1}. ${c}`).join('\n') || '  None available'}

TOP PERFORMING ADS (from user's own account):
- Best headlines: ${performerAnalysis.best_headlines.join(' | ') || 'No data'}
- Best CTAs: ${performerAnalysis.best_ctas.join(' | ') || 'No data'}

REQUIREMENTS:
- Create 3 distinct ad variations with different angles
- Each ad must have: headline (max 40 chars), primary text/copy (max 125 chars), CTA button, and target audience
- Use proven psychological principles: social proof, urgency, problem-solution, or benefit-focused
- Make headlines compelling and scroll-stopping
- Keep copy concise and action-oriented

Respond with a JSON array of exactly 3 ad objects with this structure:
[
  {
    "headline": "...",
    "ad_copy": "...",
    "cta_button": "Shop Now|Learn More|Get Started|Sign Up|Try Free|Book Now",
    "target_audience": {
      "age_min": 25,
      "age_max": 55,
      "interests": ["..."],
      "behaviors": ["..."]
    },
    "angle": "urgency|social_proof|problem_solution|benefit_focused"
  }
]

Only respond with the JSON array, no other text.`;
}

async function generateWithClaude(apiKey, prompt, campaign) {
  const client = new Anthropic({ apiKey });

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 2048,
    messages: [
      { role: 'user', content: prompt }
    ],
  });

  const content = message.content[0].text;
  return parseGeneratedAds(content, campaign);
}

async function generateWithOpenAI(apiKey, prompt, campaign) {
  const client = new OpenAI({ apiKey });

  const completion = await client.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: 'You are an expert Facebook ad copywriter.' },
      { role: 'user', content: prompt }
    ],
    response_format: { type: 'json_object' },
  });

  const content = completion.choices[0].message.content;
  return parseGeneratedAds(content, campaign);
}

function parseGeneratedAds(content, campaign) {
  try {
    // Try to parse directly
    let parsed = JSON.parse(content);

    // Handle if it's wrapped in an object
    if (parsed.ads) parsed = parsed.ads;
    if (!Array.isArray(parsed)) parsed = [parsed];

    return parsed.map(ad => ({
      headline: ad.headline || 'Check This Out',
      ad_copy: ad.ad_copy || ad.copy || ad.primary_text || '',
      cta_button: ad.cta_button || ad.cta || 'Learn More',
      target_audience: ad.target_audience || {},
      image_url: null, // Image generation to be added
    }));
  } catch (error) {
    console.error('Failed to parse AI response:', content);
    // Return a fallback ad
    return [{
      headline: `${campaign.campaign_name} - Limited Time`,
      ad_copy: 'Discover our latest offer. Click to learn more and transform your experience today.',
      cta_button: 'Learn More',
      target_audience: { age_min: 25, age_max: 55 },
      image_url: null,
    }];
  }
}

/**
 * Monitor ad performance and apply guardrails
 */
async function checkPerformanceGuardrails(ad, campaign, latestMetrics) {
  const alerts = [];

  if (campaign.pause_if_cpc_exceeds && latestMetrics.cpc > campaign.pause_if_cpc_exceeds) {
    alerts.push({
      type: 'high_cpc',
      message: `CPC ($${latestMetrics.cpc}) exceeds threshold ($${campaign.pause_if_cpc_exceeds})`,
      action: 'pause',
    });
  }

  if (campaign.daily_spend_cap && latestMetrics.spend >= campaign.daily_spend_cap) {
    alerts.push({
      type: 'spend_cap_reached',
      message: `Daily spend ($${latestMetrics.spend}) reached cap ($${campaign.daily_spend_cap})`,
      action: 'pause',
    });
  }

  if (campaign.min_performance_threshold && latestMetrics.ctr < campaign.min_performance_threshold / 100) {
    alerts.push({
      type: 'low_ctr',
      message: `CTR (${(latestMetrics.ctr * 100).toFixed(2)}%) below threshold (${campaign.min_performance_threshold}%)`,
      action: 'flag',
    });
  }

  return alerts;
}

module.exports = { generateAds, checkPerformanceGuardrails };
