import React, { useEffect, useState } from 'react';
import { adminApi } from '../api/client';
import styles from './Admin.module.css';

interface User {
  id: string;
  email: string;
  company_name?: string;
  subscription_tier: string;
  is_admin: boolean;
  created_at: string;
  campaign_count: number;
  ad_count: number;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');

  const load = (q?: string) => {
    setLoading(true);
    adminApi.getUsers(q ? { search: q } : {})
      .then((res) => {
        setUsers(res.data.users);
        setTotal(res.data.total);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Users <span className={styles.totalCount}>({total} total)</span></h1>
        <div className={styles.searchBox}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load(search)}
            placeholder="Search by email or company..."
          />
          <button onClick={() => load(search)}>Search</button>
        </div>
      </div>

      {loading ? (
        <div className={styles.loading}>Loading...</div>
      ) : (
        <div className={styles.tableCard}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Email</th>
                <th>Company</th>
                <th>Plan</th>
                <th>Campaigns</th>
                <th>Ads</th>
                <th>Admin</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.email}</td>
                  <td>{u.company_name || '—'}</td>
                  <td>
                    <span className={styles[`tier_${u.subscription_tier}`] || styles.tierDefault}>
                      {u.subscription_tier}
                    </span>
                  </td>
                  <td>{u.campaign_count}</td>
                  <td>{u.ad_count}</td>
                  <td>{u.is_admin ? 'Yes' : '—'}</td>
                  <td>{new Date(u.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
