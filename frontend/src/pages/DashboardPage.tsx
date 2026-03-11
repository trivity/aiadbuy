import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/client';
import styles from './Dashboard.module.css';

interface DashboardStats {
  active_campaigns: number;
  pending_approvals: number;
  deployed_ads: number;
  monthly_spend: number;
}

interface RecentAd {
  id: string;
  headline: string;
  status: string;
  campaign_name: string;
  cpc?: number;
  ctr?: number;
  impressions?: number;
  spend?: number;
  created_at: string;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentAds, setRecentAds] = useState<RecentAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    dashboardApi.get()
      .then((res) => {
        setStats(res.data.stats);
        setRecentAds(res.data.recent_ads);
      })
      .catch(() => setError('Failed to load dashboard data'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className={styles.loading}>Loading dashboard...</div>;
  if (error) return <div className={styles.error}>{error}</div>;

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      pending_approval: styles.statusPending,
      approved: styles.statusApproved,
      deployed: styles.statusDeployed,
      rejected: styles.statusRejected,
      paused: styles.statusPaused,
    };
    return <span className={`${styles.statusBadge} ${map[status] || ''}`}>{status.replace('_', ' ')}</span>;
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Dashboard</h1>
        <Link to="/campaigns" className={styles.primaryBtn}>+ New Campaign</Link>
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statValue}>{stats?.active_campaigns ?? 0}</div>
          <div className={styles.statLabel}>Active Campaigns</div>
        </div>
        <div className={`${styles.statCard} ${styles.statWarning}`}>
          <div className={styles.statValue}>{stats?.pending_approvals ?? 0}</div>
          <div className={styles.statLabel}>Pending Approvals</div>
          {(stats?.pending_approvals ?? 0) > 0 && (
            <Link to="/ads/pending" className={styles.statLink}>Review now</Link>
          )}
        </div>
        <div className={styles.statCard}>
          <div className={styles.statValue}>{stats?.deployed_ads ?? 0}</div>
          <div className={styles.statLabel}>Deployed Ads</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statValue}>${(stats?.monthly_spend ?? 0).toFixed(2)}</div>
          <div className={styles.statLabel}>Monthly Spend</div>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2>Recent Ads</h2>
          <Link to="/ads/deployed">View all</Link>
        </div>
        {recentAds.length === 0 ? (
          <div className={styles.emptyState}>
            <p>No ads generated yet.</p>
            <Link to="/campaigns" className={styles.primaryBtn}>Create your first campaign</Link>
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Headline</th>
                <th>Campaign</th>
                <th>Status</th>
                <th>CPC</th>
                <th>CTR</th>
                <th>Spend</th>
              </tr>
            </thead>
            <tbody>
              {recentAds.map((ad) => (
                <tr key={ad.id}>
                  <td className={styles.headlineCell}>{ad.headline || '—'}</td>
                  <td>{ad.campaign_name || '—'}</td>
                  <td>{statusBadge(ad.status)}</td>
                  <td>{ad.cpc ? `$${ad.cpc.toFixed(2)}` : '—'}</td>
                  <td>{ad.ctr ? `${(ad.ctr * 100).toFixed(2)}%` : '—'}</td>
                  <td>{ad.spend ? `$${ad.spend.toFixed(2)}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
