import React, { useEffect, useState } from 'react';
import { adminApi } from '../api/client';
import styles from './Admin.module.css';

export default function AdminRevenuePage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi.getRevenue()
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className={styles.loading}>Loading...</div>;

  return (
    <div className={styles.page}>
      <h1>Revenue Analytics</h1>

      <div className={styles.revenueStats}>
        <div className={styles.revenueCard}>
          <div className={styles.revValue}>${data?.mrr?.toFixed(2) || '0.00'}</div>
          <div className={styles.revLabel}>Monthly Recurring Revenue</div>
        </div>
        <div className={styles.revenueCard}>
          <div className={styles.revValue}>{data?.paying_customers || 0}</div>
          <div className={styles.revLabel}>Paying Customers</div>
        </div>
        <div className={styles.revenueCard}>
          <div className={styles.revValue}>${((data?.mrr || 0) * 12).toFixed(0)}</div>
          <div className={styles.revLabel}>ARR (Projected)</div>
        </div>
      </div>

      <div className={styles.revenueSection}>
        <h2>Users by Plan</h2>
        <div className={styles.tierList}>
          {(data?.users_by_tier || []).map((row: any) => (
            <div key={row.subscription_tier} className={styles.tierRow}>
              <span className={styles.tierName}>{row.subscription_tier}</span>
              <div className={styles.tierBar}>
                <div
                  className={styles.tierBarFill}
                  style={{ width: `${Math.min((row.count / Math.max(...(data?.users_by_tier || []).map((r: any) => r.count))) * 100, 100)}%` }}
                />
              </div>
              <span className={styles.tierCount}>{row.count} users</span>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.revenueSection}>
        <h2>Recent Signups (Last 30 Days)</h2>
        <table className={styles.table}>
          <thead>
            <tr><th>Date</th><th>Signups</th></tr>
          </thead>
          <tbody>
            {(data?.recent_signups || []).map((row: any) => (
              <tr key={row.date}>
                <td>{new Date(row.date).toLocaleDateString()}</td>
                <td>{row.signups}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
