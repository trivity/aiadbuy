import React, { useEffect, useState } from 'react';
import { adminApi } from '../api/client';
import styles from './Admin.module.css';

interface Package {
  id: string;
  name: string;
  slug: string;
  price_monthly: number;
  price_yearly: number;
  max_campaigns: number;
  max_ads_per_month: number;
  is_active: boolean;
  features: any;
}

export default function AdminPackagesPage() {
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '', slug: '', price_monthly: 0, price_yearly: 0,
    max_campaigns: 1, max_ads_per_month: 50,
  });

  const load = () => {
    adminApi.getPackages()
      .then((res) => setPackages(res.data.packages))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi.createPackage(form);
    setShowForm(false);
    load();
  };

  const handleToggle = async (pkg: Package) => {
    await adminApi.updatePackage(pkg.id, { is_active: !pkg.is_active });
    load();
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Subscription Packages</h1>
        <button className={styles.primaryBtn} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New Package'}
        </button>
      </div>

      {showForm && (
        <div className={styles.formCard}>
          <h2>Create Package</h2>
          <form onSubmit={handleCreate} className={styles.form}>
            <div className={styles.formGrid}>
              <div className={styles.formRow}>
                <label>Name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className={styles.formRow}>
                <label>Slug</label>
                <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="e.g. pro" required />
              </div>
              <div className={styles.formRow}>
                <label>Monthly Price ($)</label>
                <input type="number" step="0.01" value={form.price_monthly}
                  onChange={(e) => setForm({ ...form, price_monthly: parseFloat(e.target.value) })} />
              </div>
              <div className={styles.formRow}>
                <label>Yearly Price ($)</label>
                <input type="number" step="0.01" value={form.price_yearly}
                  onChange={(e) => setForm({ ...form, price_yearly: parseFloat(e.target.value) })} />
              </div>
              <div className={styles.formRow}>
                <label>Max Campaigns (-1 = unlimited)</label>
                <input type="number" value={form.max_campaigns}
                  onChange={(e) => setForm({ ...form, max_campaigns: parseInt(e.target.value) })} />
              </div>
              <div className={styles.formRow}>
                <label>Max Ads/Month (-1 = unlimited)</label>
                <input type="number" value={form.max_ads_per_month}
                  onChange={(e) => setForm({ ...form, max_ads_per_month: parseInt(e.target.value) })} />
              </div>
            </div>
            <button type="submit" className={styles.saveBtn}>Create Package</button>
          </form>
        </div>
      )}

      {loading ? (
        <div className={styles.loading}>Loading...</div>
      ) : (
        <div className={styles.packageGrid}>
          {packages.map((pkg) => (
            <div key={pkg.id} className={`${styles.packageCard} ${!pkg.is_active ? styles.inactive : ''}`}>
              <div className={styles.packageHeader}>
                <h3>{pkg.name}</h3>
                <span className={pkg.is_active ? styles.badgeActive : styles.badgeInactive}>
                  {pkg.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className={styles.packagePrice}>
                ${pkg.price_monthly}<span>/mo</span>
              </div>
              <div className={styles.packageMeta}>
                <span>{pkg.max_campaigns === -1 ? 'Unlimited' : pkg.max_campaigns} campaigns</span>
                <span>{pkg.max_ads_per_month === -1 ? 'Unlimited' : pkg.max_ads_per_month} ads/mo</span>
              </div>
              <button className={styles.toggleBtn} onClick={() => handleToggle(pkg)}>
                {pkg.is_active ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
