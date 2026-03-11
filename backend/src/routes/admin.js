const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

// All admin routes require authentication + admin role
router.use(authenticate, requireAdmin);

// GET /api/admin/packages
router.get('/packages', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM subscription_packages ORDER BY price_monthly ASC');
    res.json({ packages: result.rows });
  } catch (error) {
    console.error('Get packages error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/admin/packages
router.post('/packages', async (req, res) => {
  const { name, slug, price_monthly, price_yearly, max_campaigns, max_ads_per_month, features } = req.body;

  if (!name || !slug || price_monthly === undefined) {
    return res.status(400).json({ error: 'name, slug, and price_monthly are required' });
  }

  try {
    // Create Stripe product and prices
    let stripe_price_id_monthly = null;
    let stripe_price_id_yearly = null;

    if (process.env.STRIPE_SECRET_KEY && price_monthly > 0) {
      const product = await stripe.products.create({ name, metadata: { slug } });

      const monthlyPrice = await stripe.prices.create({
        product: product.id,
        unit_amount: Math.round(price_monthly * 100),
        currency: 'usd',
        recurring: { interval: 'month' },
      });
      stripe_price_id_monthly = monthlyPrice.id;

      if (price_yearly && price_yearly > 0) {
        const yearlyPrice = await stripe.prices.create({
          product: product.id,
          unit_amount: Math.round(price_yearly * 100),
          currency: 'usd',
          recurring: { interval: 'year' },
        });
        stripe_price_id_yearly = yearlyPrice.id;
      }
    }

    const result = await db.query(
      `INSERT INTO subscription_packages
        (name, slug, price_monthly, price_yearly, stripe_price_id_monthly, stripe_price_id_yearly, max_campaigns, max_ads_per_month, features)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [name, slug, price_monthly, price_yearly || null, stripe_price_id_monthly, stripe_price_id_yearly,
       max_campaigns || 1, max_ads_per_month || 50, features ? JSON.stringify(features) : null]
    );

    res.status(201).json({ package: result.rows[0] });
  } catch (error) {
    console.error('Create package error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/admin/packages/:id
router.put('/packages/:id', async (req, res) => {
  const allowed = ['name', 'price_monthly', 'price_yearly', 'max_campaigns', 'max_ads_per_month', 'features', 'is_active'];
  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  try {
    const setClause = Object.keys(updates).map((key, i) => `${key} = $${i + 2}`).join(', ');
    const values = [req.params.id, ...Object.values(updates)];

    const result = await db.query(
      `UPDATE subscription_packages SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Package not found' });
    }

    res.json({ package: result.rows[0] });
  } catch (error) {
    console.error('Update package error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/admin/packages/:id
router.delete('/packages/:id', async (req, res) => {
  try {
    await db.query('UPDATE subscription_packages SET is_active = false WHERE id = $1', [req.params.id]);
    res.json({ message: 'Package deactivated' });
  } catch (error) {
    console.error('Delete package error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  const { page = 1, limit = 50, search } = req.query;
  const offset = (page - 1) * limit;

  try {
    let query = `
      SELECT u.id, u.email, u.company_name, u.subscription_tier, u.is_admin, u.created_at,
             sc.stripe_customer_id, sc.subscription_id,
             COUNT(DISTINCT cs.id) as campaign_count,
             COUNT(DISTINCT ga.id) as ad_count
      FROM users u
      LEFT JOIN stripe_customers sc ON sc.user_id = u.id
      LEFT JOIN campaign_settings cs ON cs.user_id = u.id
      LEFT JOIN generated_ads ga ON ga.user_id = u.id
    `;
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      query += ` WHERE u.email ILIKE $${params.length} OR u.company_name ILIKE $${params.length}`;
    }

    query += ` GROUP BY u.id, sc.stripe_customer_id, sc.subscription_id ORDER BY u.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const result = await db.query(query, params);

    const countResult = await db.query('SELECT COUNT(*) FROM users');

    res.json({
      users: result.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (error) {
    console.error('Admin get users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/admin/revenue
router.get('/revenue', async (req, res) => {
  try {
    const [mrr, usersByTier, recentSignups] = await Promise.all([
      db.query(`
        SELECT
          SUM(CASE WHEN sp.price_monthly > 0 THEN sp.price_monthly ELSE 0 END) as mrr,
          COUNT(sc.id) as paying_customers
        FROM stripe_customers sc
        JOIN users u ON sc.user_id = u.id
        JOIN subscription_packages sp ON sp.slug = u.subscription_tier
        WHERE sc.subscription_id IS NOT NULL
      `),
      db.query(`
        SELECT subscription_tier, COUNT(*) as count
        FROM users
        GROUP BY subscription_tier
        ORDER BY count DESC
      `),
      db.query(`
        SELECT DATE(created_at) as date, COUNT(*) as signups
        FROM users
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      `),
    ]);

    res.json({
      mrr: parseFloat(mrr.rows[0].mrr || 0),
      paying_customers: parseInt(mrr.rows[0].paying_customers || 0),
      users_by_tier: usersByTier.rows,
      recent_signups: recentSignups.rows,
    });
  } catch (error) {
    console.error('Admin revenue error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
