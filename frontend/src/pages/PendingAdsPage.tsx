import React, { useEffect, useState } from 'react';
import { adsApi } from '../api/client';
import styles from './Dashboard.module.css';

interface Ad {
  id: string;
  headline: string;
  ad_copy: string;
  cta_button: string;
  campaign_name: string;
  estimated_daily_budget: number;
  approval_sent_at: string;
  expires_at?: string;
}

export default function PendingAdsPage() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const load = () => {
    adsApi.getPendingApproval()
      .then((res) => setAds(res.data.ads))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleApprove = async (id: string) => {
    setProcessing(id);
    try {
      await adsApi.approve(id);
      setMessage('Ad approved and deployment initiated!');
      load();
    } catch {
      setMessage('Failed to approve ad');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = window.prompt('Rejection reason (optional):') || '';
    setProcessing(id);
    try {
      await adsApi.reject(id, reason);
      setMessage('Ad rejected.');
      load();
    } catch {
      setMessage('Failed to reject ad');
    } finally {
      setProcessing(null);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Pending Approval</h1>
        <span className={styles.count}>{ads.length} ad{ads.length !== 1 ? 's' : ''} waiting</span>
      </div>

      {message && <div className={styles.infoAlert}>{message}</div>}

      {loading ? (
        <div className={styles.loading}>Loading...</div>
      ) : ads.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No ads pending approval. Generate ads from your campaigns.</p>
        </div>
      ) : (
        <div className={styles.adCards}>
          {ads.map((ad) => (
            <div key={ad.id} className={styles.adCard}>
              <div className={styles.adCardHeader}>
                <div>
                  <div className={styles.adCampaign}>{ad.campaign_name}</div>
                  <div className={styles.adHeadline}>{ad.headline}</div>
                </div>
                <div className={styles.adBudget}>${ad.estimated_daily_budget}/day</div>
              </div>

              <div className={styles.adCopy}>{ad.ad_copy}</div>

              <div className={styles.adMeta}>
                <span className={styles.ctaTag}>{ad.cta_button}</span>
                <span className={styles.adDate}>
                  Sent {new Date(ad.approval_sent_at).toLocaleDateString()}
                </span>
              </div>

              <div className={styles.adActions}>
                <button
                  className={styles.approveBtn}
                  onClick={() => handleApprove(ad.id)}
                  disabled={processing === ad.id}
                >
                  {processing === ad.id ? 'Processing...' : 'Approve & Deploy'}
                </button>
                <button
                  className={styles.rejectBtn}
                  onClick={() => handleReject(ad.id)}
                  disabled={processing === ad.id}
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
