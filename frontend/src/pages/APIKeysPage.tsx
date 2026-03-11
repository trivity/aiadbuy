import React, { useEffect, useState } from 'react';
import { apiKeysApi } from '../api/client';
import styles from './Settings.module.css';

export default function APIKeysPage() {
  const [current, setCurrent] = useState<any>(null);
  const [form, setForm] = useState({
    meta_api_key: '',
    openai_api_key: '',
    claude_api_key: '',
    meta_ad_account_id: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiKeysApi.get()
      .then((res) => setCurrent(res.data.api_keys))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      // Only send non-empty fields
      const payload: any = {};
      if (form.meta_api_key) payload.meta_api_key = form.meta_api_key;
      if (form.openai_api_key) payload.openai_api_key = form.openai_api_key;
      if (form.claude_api_key) payload.claude_api_key = form.claude_api_key;
      if (form.meta_ad_account_id) payload.meta_ad_account_id = form.meta_ad_account_id;

      await apiKeysApi.save(payload);
      setMessage('API keys saved successfully!');
      setForm({ meta_api_key: '', openai_api_key: '', claude_api_key: '', meta_ad_account_id: '' });

      // Refresh current keys
      const res = await apiKeysApi.get();
      setCurrent(res.data.api_keys);
    } catch (err: any) {
      setMessage(err.response?.data?.error || 'Failed to save API keys');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className={styles.loading}>Loading...</div>;

  return (
    <div className={styles.page}>
      <h1>API Key Management</h1>
      <p className={styles.subtitle}>Configure your integrations. Keys are stored encrypted.</p>

      {current && (
        <div className={styles.currentKeys}>
          <h2>Current Keys</h2>
          <div className={styles.keyGrid}>
            {[
              { label: 'Meta API Key', value: current.meta_api_key },
              { label: 'OpenAI API Key', value: current.openai_api_key },
              { label: 'Claude API Key', value: current.claude_api_key },
              { label: 'Meta Ad Account ID', value: current.meta_ad_account_id },
            ].map(({ label, value }) => (
              <div key={label} className={styles.keyItem}>
                <span className={styles.keyLabel}>{label}</span>
                <span className={value ? styles.keyValue : styles.keyMissing}>
                  {value || 'Not configured'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.formCard}>
        <h2>Update Keys</h2>
        <p className={styles.hint}>Leave fields empty to keep existing values.</p>
        {message && (
          <div className={message.includes('success') ? styles.successAlert : styles.errorAlert}>
            {message}
          </div>
        )}
        <form onSubmit={handleSave} className={styles.form}>
          {[
            { id: 'meta_api_key', label: 'Meta API Key', placeholder: 'EAAxxxxx...', hint: 'From Facebook Developer Console' },
            { id: 'meta_ad_account_id', label: 'Meta Ad Account ID', placeholder: 'act_123456789', hint: 'From Ads Manager' },
            { id: 'openai_api_key', label: 'OpenAI API Key', placeholder: 'sk-...', hint: 'From platform.openai.com' },
            { id: 'claude_api_key', label: 'Claude (Anthropic) API Key', placeholder: 'sk-ant-...', hint: 'From console.anthropic.com' },
          ].map(({ id, label, placeholder, hint }) => (
            <div key={id} className={styles.formRow}>
              <label htmlFor={id}>{label}</label>
              <input
                id={id}
                type="password"
                value={(form as any)[id]}
                onChange={(e) => setForm({ ...form, [id]: e.target.value })}
                placeholder={placeholder}
                autoComplete="off"
              />
              <span className={styles.fieldHint}>{hint}</span>
            </div>
          ))}
          <button type="submit" className={styles.saveBtn} disabled={saving}>
            {saving ? 'Saving...' : 'Save API Keys'}
          </button>
        </form>
      </div>
    </div>
  );
}
