import React, { useEffect, useState } from 'react';
import { campaignsApi, adsApi } from '../api/client';
import styles from './Dashboard.module.css';

interface Campaign {
  id: string;
  campaign_name: string;
  daily_spend_cap: number;
  approval_required: boolean;
  auto_deploy: boolean;
  is_active: boolean;
  created_at: string;
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [generating, setGenerating] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    campaign_name: '',
    daily_spend_cap: 50,
    min_performance_threshold: 1.0,
    pause_if_cpc_exceeds: 5.0,
    approval_required: true,
    auto_deploy: false,
    competitor_keywords: '',
  });

  const load = () => {
    campaignsApi.list()
      .then((res) => setCampaigns(res.data.campaigns))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campaignsApi.create({
        ...form,
        competitor_keywords: form.competitor_keywords
          ? form.competitor_keywords.split(',').map(k => k.trim())
          : [],
      });
      setShowForm(false);
      setForm({
        campaign_name: '', daily_spend_cap: 50, min_performance_threshold: 1.0,
        pause_if_cpc_exceeds: 5.0, approval_required: true, auto_deploy: false, competitor_keywords: '',
      });
      load();
    } catch (err: any) {
      setMessage(err.response?.data?.error || 'Failed to create campaign');
    }
  };

  const handleGenerate = async (campaignId: string) => {
    setGenerating(campaignId);
    setMessage('');
    try {
      await adsApi.generate(campaignId);
      setMessage('Ad generation started! Check Pending Approval for results.');
    } catch (err: any) {
      setMessage(err.response?.data?.error || 'Failed to generate ads');
    } finally {
      setGenerating(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this campaign?')) return;
    await campaignsApi.delete(id);
    load();
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Campaigns</h1>
        <button className={styles.primaryBtn} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New Campaign'}
        </button>
      </div>

      {message && (
        <div className={message.includes('started') ? styles.successAlert : styles.errorAlert || styles.error}>
          {message}
        </div>
      )}

      {showForm && (
        <div className={styles.formCard}>
          <h2>Create Campaign</h2>
          <form onSubmit={handleCreate} className={styles.campaignForm}>
            <div className={styles.formRow}>
              <label>Campaign Name *</label>
              <input
                type="text"
                value={form.campaign_name}
                onChange={(e) => setForm({ ...form, campaign_name: e.target.value })}
                required
                placeholder="e.g. Summer Sale 2024"
              />
            </div>
            <div className={styles.formGrid}>
              <div className={styles.formRow}>
                <label>Daily Spend Cap ($)</label>
                <input type="number" step="0.01" value={form.daily_spend_cap}
                  onChange={(e) => setForm({ ...form, daily_spend_cap: parseFloat(e.target.value) })} />
              </div>
              <div className={styles.formRow}>
                <label>Pause if CPC exceeds ($)</label>
                <input type="number" step="0.01" value={form.pause_if_cpc_exceeds}
                  onChange={(e) => setForm({ ...form, pause_if_cpc_exceeds: parseFloat(e.target.value) })} />
              </div>
              <div className={styles.formRow}>
                <label>Min CTR Threshold (%)</label>
                <input type="number" step="0.1" value={form.min_performance_threshold}
                  onChange={(e) => setForm({ ...form, min_performance_threshold: parseFloat(e.target.value) })} />
              </div>
            </div>
            <div className={styles.formRow}>
              <label>Competitor Keywords (comma-separated)</label>
              <input type="text" value={form.competitor_keywords}
                onChange={(e) => setForm({ ...form, competitor_keywords: e.target.value })}
                placeholder="fitness, weight loss, gym membership" />
            </div>
            <div className={styles.checkboxRow}>
              <label>
                <input type="checkbox" checked={form.approval_required}
                  onChange={(e) => setForm({ ...form, approval_required: e.target.checked })} />
                Require approval before deployment
              </label>
              <label>
                <input type="checkbox" checked={form.auto_deploy}
                  onChange={(e) => setForm({ ...form, auto_deploy: e.target.checked })} />
                Auto-deploy approved ads
              </label>
            </div>
            <button type="submit" className={styles.primaryBtn}>Create Campaign</button>
          </form>
        </div>
      )}

      {loading ? (
        <div className={styles.loading}>Loading campaigns...</div>
      ) : campaigns.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No campaigns yet. Create your first campaign to get started.</p>
        </div>
      ) : (
        <div className={styles.campaignGrid}>
          {campaigns.map((c) => (
            <div key={c.id} className={styles.campaignCard}>
              <div className={styles.campaignHeader}>
                <h3>{c.campaign_name}</h3>
                <span className={c.is_active ? styles.badgeActive : styles.badgeInactive}>
                  {c.is_active ? 'Active' : 'Paused'}
                </span>
              </div>
              <div className={styles.campaignMeta}>
                <span>Daily cap: <strong>${c.daily_spend_cap}</strong></span>
                <span>{c.approval_required ? 'Approval required' : 'No approval'}</span>
              </div>
              <div className={styles.campaignActions}>
                <button
                  className={styles.generateBtn}
                  onClick={() => handleGenerate(c.id)}
                  disabled={generating === c.id}
                >
                  {generating === c.id ? 'Generating...' : 'Generate Ads'}
                </button>
                <button className={styles.deleteBtn} onClick={() => handleDelete(c.id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
