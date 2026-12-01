import React, { useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

type AdminTab = 'overview' | 'users' | 'work' | 'disputes' | 'support' | 'audit';

async function adminFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('bh_admin_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message || `Admin request failed (${res.status})`);
  }
  return (body?.data ?? body) as T;
}

export default function AdminApp({ onBack }: { onBack: () => void }) {
  const [admin, setAdmin] = useState<any>(() => {
    const raw = localStorage.getItem('bh_admin_profile');
    return raw ? JSON.parse(raw) : null;
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<AdminTab>('overview');

  const [overview, setOverview] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedUser, setSelectedUser] = useState<any>(null);

  // Permanent Deletion Modal state
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [confirmId, setConfirmId] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [adminPassConfirm, setAdminPassConfirm] = useState('');

  const [workRecords, setWorkRecords] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  async function loadTab(currentTab: AdminTab) {
    setError('');
    try {
      if (currentTab === 'overview') {
        const [ov, an] = await Promise.all([
          adminFetch('/admin/dashboard/overview'),
          adminFetch<{ daily_activity: any[] }>('/admin/dashboard/analytics'),
        ]);
        setOverview(ov);
        setAnalytics(an.daily_activity || []);
      } else if (currentTab === 'users') {
        const qs = new URLSearchParams({ q: searchQ, role: roleFilter, status: statusFilter }).toString();
        const data = await adminFetch<{ users: any[] }>(`/admin/users?${qs}`);
        setUsers(data.users || []);
      } else if (currentTab === 'work') {
        const data = await adminFetch<{ work_records: any[] }>('/admin/work-records');
        setWorkRecords(data.work_records || []);
      } else if (currentTab === 'disputes') {
        const data = await adminFetch<{ disputes: any[] }>('/admin/disputes');
        setDisputes(data.disputes || []);
      } else if (currentTab === 'support') {
        const data = await adminFetch<{ tickets: any[] }>('/admin/support/tickets');
        setTickets(data.tickets || []);
      } else if (currentTab === 'audit') {
        const data = await adminFetch<{ audit_logs: any[] }>('/admin/audit-logs');
        setAuditLogs(data.audit_logs || []);
      }
    } catch (e: any) {
      setError(e.message);
    }
  }

  useEffect(() => {
    if (admin) loadTab(tab);
  }, [admin, tab]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const data = await adminFetch<any>('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('bh_admin_token', data.token);
      localStorage.setItem('bh_admin_profile', JSON.stringify(data.admin));
      setAdmin(data.admin);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleUserStatus(u: any) {
    const next = u.account_status === 'suspended' ? 'active' : 'suspended';
    try {
      await adminFetch(`/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next, reason: `Admin changed status to ${next}` }),
      });
      await loadTab('users');
      if (selectedUser?.user?.id === u.id) {
        const detail = await adminFetch(`/admin/users/${u.id}`);
        setSelectedUser(detail);
      }
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function executePermanentDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!deleteTarget) return;
    setError('');
    try {
      await adminFetch(`/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
        body: JSON.stringify({
          confirm_identifier: confirmId,
          reason: deleteReason,
          admin_password: adminPassConfirm,
        }),
      });
      setDeleteTarget(null);
      setConfirmId('');
      setDeleteReason('');
      setAdminPassConfirm('');
      setSelectedUser(null);
      await loadTab('users');
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!admin) {
    return (
      <div style={{ maxWidth: 420, margin: '80px auto', padding: 24 }} className="card">
        <div className="brand" style={{ borderBottom: 'none' }}>
          BoloHisaab Admin Control Center
          <small>Restricted Administrative Access (/admin)</small>
        </div>
        {error && <div className="error-box">{error}</div>}
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input type="email" placeholder="Admin Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" placeholder="Admin Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button className="btn" type="submit">Sign In to Admin</button>
          <button className="btn-outline" type="button" onClick={onBack}>Back to Home</button>
        </form>
      </div>
    );
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          Admin Control
          <small>{admin.role} · {admin.email}</small>
        </div>
        <button className={`nav-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>Overview &amp; Analytics</button>
        <button className={`nav-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>Users Directory</button>
        <button className={`nav-btn ${tab === 'work' ? 'active' : ''}`} onClick={() => setTab('work')}>Work &amp; Wages</button>
        <button className={`nav-btn ${tab === 'disputes' ? 'active' : ''}`} onClick={() => setTab('disputes')}>Disputes</button>
        <button className={`nav-btn ${tab === 'support' ? 'active' : ''}`} onClick={() => setTab('support')}>Support Tickets</button>
        <button className={`nav-btn ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>Audit Logs</button>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn-outline" onClick={onBack}>Public Site</button>
          <button
            className="btn-danger"
            onClick={() => {
              localStorage.removeItem('bh_admin_token');
              localStorage.removeItem('bh_admin_profile');
              setAdmin(null);
            }}
          >
            Admin Logout
          </button>
        </div>
      </aside>

      <main className="main">
        {error && <div className="error-box">{error}</div>}

        {tab === 'overview' && overview && (
          <>
            <h2 style={{ marginTop: 0 }}>Platform Overview</h2>
            <div className="grid-4">
              <div className="card"><div className="kpi-val">{overview.total_users}</div><div className="kpi-lbl">Total Users ({overview.active_users} active)</div></div>
              <div className="card"><div className="kpi-val">{overview.total_workers}</div><div className="kpi-lbl">Workers ({overview.suspended_accounts} suspended)</div></div>
              <div className="card"><div className="kpi-val">₹{overview.total_recorded_wages}</div><div className="kpi-lbl">Recorded Wages (₹{overview.pending_wage_payments} pending)</div></div>
              <div className="card"><div className="kpi-val">{overview.open_disputes}</div><div className="kpi-lbl">Open Disputes · {overview.deleted_accounts} deleted</div></div>
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>14-Day Activity (Registrations &amp; Work Records)</h3>
              <table>
                <thead><tr><th>Date</th><th>New Users</th><th>Work Records</th></tr></thead>
                <tbody>
                  {analytics.map((d) => (
                    <tr key={d.day}><td>{d.day}</td><td>{d.registrations}</td><td>{d.work_records}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'users' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>User Management</h3>
            <div className="row-gap" style={{ marginBottom: 12 }}>
              <input placeholder="Search name, phone, email, ID" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="">All Roles</option>
                <option value="worker">Worker</option>
                <option value="employer">Employer</option>
                <option value="contractor">Contractor</option>
                <option value="company">Company</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="deleted">Deleted</option>
              </select>
              <button className="btn" onClick={() => loadTab('users')}>Search</button>
            </div>
            <table>
              <thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.phone}</td>
                    <td>{u.role}</td>
                    <td>{u.account_status}</td>
                    <td className="row-gap">
                      <button className="btn-outline" onClick={async () => setSelectedUser(await adminFetch(`/admin/users/${u.id}`))}>View</button>
                      {u.account_status !== 'deleted' && admin.role !== 'read_only_admin' && (
                        <button className="btn-outline" onClick={() => toggleUserStatus(u)}>
                          {u.account_status === 'suspended' ? 'Reactivate' : 'Suspend'}
                        </button>
                      )}
                      {admin.role === 'super_admin' && u.account_status !== 'deleted' && (
                        <button className="btn-danger" onClick={() => setDeleteTarget(u)}>Delete Permanently</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {selectedUser && (
          <div className="card" style={{ marginTop: 16 }}>
            <div className="topbar" style={{ marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>User Detail: {selectedUser.user.name}</h3>
              <button className="btn-outline" onClick={() => setSelectedUser(null)}>Close</button>
            </div>
            <p>ID: <code>{selectedUser.user.id}</code> | Phone: {selectedUser.user.phone} | Role: {selectedUser.user.role} | Status: {selectedUser.user.account_status}</p>
            <p>Work Entries: {selectedUser.summary.work_entries} | Agreed: ₹{selectedUser.summary.total_agreed} | Paid: ₹{selectedUser.summary.total_paid} | Attendance Logs: {selectedUser.summary.attendance_logs}</p>
          </div>
        )}

        {deleteTarget && (
          <div className="card" style={{ marginTop: 16, borderColor: '#DC2626', background: '#FEF2F2' }}>
            <h3 style={{ marginTop: 0, color: '#991B1B' }}>Permanent User Data Deletion (Super Admin Only)</h3>
            <p style={{ fontSize: 13 }}>
              This permanently erases personal identifiers (name, mobile, email, credentials, skills) for <strong>{deleteTarget.name}</strong> while anonymizing legally required financial ledger history.
            </p>
            <form onSubmit={executePermanentDelete} className="row-gap">
              <input placeholder={`Type exact User ID: ${deleteTarget.id}`} value={confirmId} onChange={(e) => setConfirmId(e.target.value)} style={{ minWidth: 280 }} required />
              <input placeholder="Deletion Reason (min 5 chars)" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} required />
              <input type="password" placeholder="Re-enter Super Admin Password" value={adminPassConfirm} onChange={(e) => setAdminPassConfirm(e.target.value)} required />
              <button className="btn-danger" type="submit">Confirm Permanent Deletion</button>
              <button className="btn-outline" type="button" onClick={() => setDeleteTarget(null)}>Cancel</button>
            </form>
          </div>
        )}

        {tab === 'work' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Work &amp; Wage Records</h3>
            <table>
              <thead><tr><th>Worker</th><th>Date</th><th>Hours</th><th>Agreed Wage</th><th>Status</th><th>Verification</th></tr></thead>
              <tbody>
                {workRecords.map((w) => (
                  <tr key={w.id}><td>{w.worker_name}</td><td>{w.work_date}</td><td>{w.working_hours}h</td><td>₹{w.agreed_wage}</td><td>{w.status}</td><td>{w.verification_status}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'disputes' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Disputes Oversight</h3>
            <table>
              <thead><tr><th>Worker</th><th>Type</th><th>Expected / Recorded</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {disputes.map((d) => (
                  <tr key={d.id}>
                    <td>{d.worker_name}</td><td>{d.dispute_type}</td><td>₹{d.expected_amount} / ₹{d.recorded_amount}</td><td>{d.status}</td>
                    <td>
                      <button className="btn-outline" onClick={async () => { await adminFetch(`/admin/disputes/${d.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'resolved', note: 'Resolved by admin' }) }); loadTab('disputes'); }}>
                        Mark Resolved
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'support' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Support Tickets</h3>
            <table>
              <thead><tr><th>User</th><th>Category</th><th>Priority</th><th>Subject</th><th>Status</th></tr></thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}><td>{t.user_name}</td><td>{t.category}</td><td>{t.priority}</td><td>{t.subject}</td><td>{t.status}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'audit' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Admin Audit Logs (Zero PII)</h3>
            <table>
              <thead><tr><th>Admin</th><th>Action</th><th>Target</th><th>Reason</th><th>Result</th></tr></thead>
              <tbody>
                {auditLogs.map((l) => (
                  <tr key={l.id}><td>{l.admin_email}</td><td>{l.action_type}</td><td>{l.target_type}:{l.target_id}</td><td>{l.reason}</td><td>{l.result}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
