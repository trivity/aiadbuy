import React, { useEffect, useState } from 'react';
import { adminApi, stripeApi } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import styles from './Billing.module.css';

interface Package {
  id: string;
  name: string;
  slug: string;
  price_monthly: number;
  price_yearly: number;
  max_campaigns: number;
  max_ads_per_month: number;
  features: any;
  is_active: boolean;
}

export default function BillingPage() {
  const { user } = useAuth();
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly');

  const urlParams = new URLSearchParams(window.location.search);
  const success = urlParams.get('success');
  const canceled = urlParams.get('canceled');

  useEffect(() => {
    adminApi.getPackages()
      .then((res) => setPackages(res.data.packages.filter((p: Package) => p.is_active)))
      .finally(() => setLoading(false));
  }, []);

  const handleSubscribe = async (slug: string) => {
    if (slug === 'enterprise') {
      window.location.href = `mailto:sales@agentadbuy.com?subject=Enterprise%20Inquiry`;
      return;
    }
    setProcessing(slug);
    try {
      const res = await stripeApi.createCheckout(slug, interval);
      window.location.href = res.data.url;
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to start checkout');
    } finally {
      setProcessing(null);
    }
  };

  const handleManageBilling = async () => {
    try {
      const res = await stripeApi.getPortal();
      window.location.href = res.data.url;
    } catch {
      alert('No billing account found');
    }
  };

  const featureList = (features: any) => {
    if (!features) return [];
    const map: Record<string, string> = {
      email_approvals: 'Email approval workflow',
      performance_dashboard: 'Performance dashboard',
      advanced_workflows: 'Advanced approval workflows',
      real_time_alerts: 'Real-time performance alerts',
      dedicated_manager: 'Dedicated account manager',
      custom_integrations: 'Custom integrations',
      white_label: 'White-label option',
    };
    return Object.keys(features)
      .filter(k => features[k] === true)
      .map(k => map[k] || k);
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Billing & Plans</h1>
        <div className={styles.currentPlan}>
          Current plan: <strong>{user?.subscription_tier}</strong>
          <button className={styles.manageBtn} onClick={handleManageBilling}>
            Manage Billing
          </button>
        </div>
      </div>

      {success && (
        <div className={styles.successBanner}>
          Subscription activated successfully! Your plan has been upgraded.
        </div>
      )}
      {canceled && (
        <div className={styles.infoBanner}>
          Checkout was canceled. Your plan was not changed.
        </div>
      )}

      <div className={styles.intervalToggle}>
        <button
          className={interval === 'monthly' ? styles.intervalActive : styles.intervalBtn}
          onClick={() => setInterval('monthly')}
        >Monthly</button>
        <button
          className={interval === 'yearly' ? styles.intervalActive : styles.intervalBtn}
          onClick={() => setInterval('yearly')}
        >Yearly <span className={styles.saveBadge}>Save ~17%</span></button>
      </div>

      {loading ? (
        <div className={styles.loading}>Loading plans...</div>
      ) : (
        <div className={styles.plansGrid}>
          {packages.map((pkg) => (
            <div
              key={pkg.id}
              className={`${styles.planCard} ${pkg.slug === 'pro' ? styles.planFeatured : ''} ${user?.subscription_tier === pkg.slug ? styles.planCurrent : ''}`}
            >
              {pkg.slug === 'pro' && <div className={styles.featuredLabel}>Most Popular</div>}
              {user?.subscription_tier === pkg.slug && <div className={styles.currentLabel}>Current Plan</div>}

              <h2>{pkg.name}</h2>

              <div className={styles.price}>
                {pkg.price_monthly === 0 ? (
                  <span className={styles.priceValue}>Custom</span>
                ) : (
                  <>
                    <span className={styles.priceCurrency}>$</span>
                    <span className={styles.priceValue}>
                      {interval === 'yearly' && pkg.price_yearly
                        ? (pkg.price_yearly / 12).toFixed(0)
                        : pkg.price_monthly}
                    </span>
                    <span className={styles.pricePeriod}>/mo</span>
                  </>
                )}
              </div>

              {interval === 'yearly' && pkg.price_yearly > 0 && (
                <div className={styles.yearlyNote}>
                  Billed ${pkg.price_yearly}/year
                </div>
              )}

              <ul className={styles.featureList}>
                <li>
                  {pkg.max_campaigns === -1 ? 'Unlimited' : pkg.max_campaigns} campaign{pkg.max_campaigns !== 1 ? 's' : ''}
                </li>
                <li>
                  {pkg.max_ads_per_month === -1 ? 'Unlimited' : `Up to ${pkg.max_ads_per_month}`} ads/month
                </li>
                {featureList(pkg.features).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>

              <button
                className={`${styles.subscribeBtn} ${pkg.slug === 'pro' ? styles.subscribeBtnFeatured : ''}`}
                onClick={() => handleSubscribe(pkg.slug)}
                disabled={processing === pkg.slug || user?.subscription_tier === pkg.slug}
              >
                {processing === pkg.slug ? 'Loading...'
                  : user?.subscription_tier === pkg.slug ? 'Current Plan'
                  : pkg.slug === 'enterprise' ? 'Contact Sales'
                  : 'Subscribe'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
