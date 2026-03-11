import React, { useEffect, useState } from 'react';
import { adsApi } from '../api/client';
import styles from './Dashboard.module.css';

interface DeployedAd {
  id: string;
  headline: string;
  ad_copy: string;
  cta_button: string;
  status: string;
  campaign_name: string;
  deployed_at: string;
  cpc?: number;
  ctr?: number;
  impressions?: number;
  clicks?: number;
  spend?: number;
}

export default function DeployedAdsPage() {
  const [ads, setAds] = useState<DeployedAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [pausing, setPausing] = useState<string | null>(null);

  const load = () => {
    adsApi.getDeployed()
      .then((res) => setAds(res.data.ads))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handlePause = async (id: string) => {
    setPausing(id);
    try {
      await adsApi.pause(id);
      load();
    } finally {
      setPausing(null);
    }
  };

  const statusBadge = (status: string) => {
    const classes: Record<string, string> = {
      deployed: styles.statusDeployed,
      paused: styles.statusPaused,
    };
    return <span className={`${styles.statusBadge} ${classes[status] || ''}`}>{status}</span>;
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Deployed Ads</h1>
        <span className={styles.count}>{ads.length} ad{ads.length !== 1 ? 's' : ''}</span>
      </div>

      {loading ? (
        <div className={styles.loading}>Loading...</div>
      ) : ads.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No deployed ads yet. Generate and approve ads from your campaigns.</p>
        </div>
      ) : (
        <div className={styles.section}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Ad</th>
                <th>Campaign</th>
                <th>Status</th>
                <th>Impressions</th>
                <th>Clicks</th>
                <th>CPC</th>
                <th>CTR</th>
                <th>Spend</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {ads.map((ad) => (
                <tr key={ad.id}>
                  <td>
                    <div className={styles.adHeadlineSmall}>{ad.headline}</div>
                    <div className={styles.adCopySmall}>{ad.ad_copy?.substring(0, 60)}...</div>
                  </td>
                  <td>{ad.campaign_name || '—'}</td>
                  <td>{statusBadge(ad.status)}</td>
                  <td>{ad.impressions?.toLocaleString() || '—'}</td>
                  <td>{ad.clicks?.toLocaleString() || '—'}</td>
                  <td>{ad.cpc ? `$${ad.cpc.toFixed(2)}` : '—'}</td>
                  <td>{ad.ctr ? `${(ad.ctr * 100).toFixed(2)}%` : '—'}</td>
                  <td>{ad.spend ? `$${ad.spend.toFixed(2)}` : '—'}</td>
                  <td>
                    {ad.status === 'deployed' && (
                      <button
                        className={styles.pauseBtn}
                        onClick={() => handlePause(ad.id)}
                        disabled={pausing === ad.id}
                      >
                        {pausing === ad.id ? '...' : 'Pause'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
