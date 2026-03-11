const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const Stripe = require('stripe');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// POST /api/stripe/create-checkout-session
router.post('/create-checkout-session', authenticate, async (req, res) => {
  const { package_slug, billing_interval = 'monthly' } = req.body;

  try {
    const pkgResult = await db.query(
      'SELECT * FROM subscription_packages WHERE slug = $1 AND is_active = true',
      [package_slug]
    );

    if (pkgResult.rows.length === 0) {
      return res.status(404).json({ error: 'Package not found' });
    }

    const pkg = pkgResult.rows[0];
    const priceId = billing_interval === 'yearly'
      ? pkg.stripe_price_id_yearly
      : pkg.stripe_price_id_monthly;

    if (!priceId) {
      return res.status(400).json({ error: 'No Stripe price configured for this package' });
    }

    // Get or create Stripe customer
    let stripeCustomerId;
    const customerResult = await db.query(
      'SELECT stripe_customer_id FROM stripe_customers WHERE user_id = $1',
      [req.user.id]
    );

    if (customerResult.rows.length > 0) {
      stripeCustomerId = customerResult.rows[0].stripe_customer_id;
    } else {
      const customer = await stripe.customers.create({
        email: req.user.email,
        metadata: { user_id: req.user.id },
      });
      stripeCustomerId = customer.id;

      await db.query(
        'INSERT INTO stripe_customers (user_id, stripe_customer_id, billing_email) VALUES ($1, $2, $3)',
        [req.user.id, stripeCustomerId, req.user.email]
      );
    }

    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'subscription',
      success_url: `${process.env.FRONTEND_URL}/billing?success=true`,
      cancel_url: `${process.env.FRONTEND_URL}/billing?canceled=true`,
      metadata: { user_id: req.user.id, package_slug },
    });

    res.json({ url: session.url });
  } catch (error) {
    console.error('Checkout session error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/stripe/webhook
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const { user_id, package_slug } = session.metadata;

        await db.query(
          `UPDATE stripe_customers
           SET subscription_id = $1, current_tier = $2, updated_at = NOW()
           WHERE user_id = $3`,
          [session.subscription, package_slug, user_id]
        );

        await db.query(
          'UPDATE users SET subscription_tier = $1 WHERE id = $2',
          [package_slug, user_id]
        );
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object;

        await db.query(
          `UPDATE stripe_customers SET subscription_id = NULL, current_tier = 'starter', updated_at = NOW()
           WHERE stripe_customer_id = $1`,
          [subscription.customer]
        );

        const customerResult = await db.query(
          'SELECT user_id FROM stripe_customers WHERE stripe_customer_id = $1',
          [subscription.customer]
        );

        if (customerResult.rows.length > 0) {
          await db.query(
            "UPDATE users SET subscription_tier = 'starter' WHERE id = $1",
            [customerResult.rows[0].user_id]
          );
        }
        break;
      }

      case 'invoice.payment_failed': {
        console.log('Payment failed for customer:', event.data.object.customer);
        // TODO: Send payment failure notification email
        break;
      }
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Webhook handler error:', error);
    res.status(500).json({ error: 'Webhook handler failed' });
  }
});

// GET /api/stripe/portal
router.get('/portal', authenticate, async (req, res) => {
  try {
    const customerResult = await db.query(
      'SELECT stripe_customer_id FROM stripe_customers WHERE user_id = $1',
      [req.user.id]
    );

    if (customerResult.rows.length === 0 || !customerResult.rows[0].stripe_customer_id) {
      return res.status(404).json({ error: 'No billing account found' });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: customerResult.rows[0].stripe_customer_id,
      return_url: `${process.env.FRONTEND_URL}/billing`,
    });

    res.json({ url: session.url });
  } catch (error) {
    console.error('Portal error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
