import React, { useEffect, useState } from 'react';
import { apiFetch, clearSession, getToken, setSession } from './api';
import LandingPage from './LandingPage';
import AdminApp from './AdminApp';

type Tab = 'overview' | 'workers' | 'worksites' | 'agreements' | 'verifications';

export default function App() {
  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(path: string) {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
      setRoute(path);
    }
  }

  if (route.startsWith('/admin')) {
    return <AdminApp onBack={() => navigate('/')} />;
  }
  if (route === '/' || route === '') {
    return <LandingPage onNavigate={navigate} />;
  }

  return <EmployerPortal onHome={() => navigate('/')} />;
}

function EmployerPortal({ onHome }: { onHome: () => void }) {
  const [authed, setAuthed] = useState<boolean>(!!getToken());
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('employer');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('overview');

  const [orgs, setOrgs] = useState<any[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [analytics, setAnalytics] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [worksites, setWorksites] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);

  // Forms
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgType, setNewOrgType] = useState('employer');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteRole, setInviteRole] = useState('worker');
  const [inviteWage, setInviteWage] = useState('600');
  const [siteName, setSiteName] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [agreePhone, setAgreePhone] = useState('');
  const [agreeType, setAgreeType] = useState('daily');
  const [agreeRate, setAgreeRate] = useState('650');

  async function loadOrgs() {
    try {
      const data = await apiFetch<{ organizations: any[] }>('/v1/organizations');
      setOrgs(data.organizations || []);
      if (!selectedOrgId && data.organizations?.length) {
        setSelectedOrgId(data.organizations[0].id);
      }
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function loadOrgDetails(orgId: string) {
    if (!orgId) return;
    try {
      const [an, mem, ws, ag, ver] = await Promise.all([
        apiFetch(`/v1/organizations/${orgId}/analytics`),
        apiFetch<{ members: any[] }>(`/v1/organizations/${orgId}/members`),
        apiFetch<{ worksites: any[] }>(`/v1/organizations/${orgId}/worksites`),
        apiFetch<{ agreements: any[] }>(`/v1/wage-agreements?organization_id=${orgId}`),
        apiFetch<{ items: any[] }>('/v1/verifications/pending'),
      ]);
      setAnalytics(an);
      setMembers(mem.members || []);
      setWorksites(ws.worksites || []);
      setAgreements(ag.agreements || []);
      setVerifications(ver.items || []);
    } catch (e: any) {
      setError(e.message);
    }
  }

  useEffect(() => {
    if (authed) loadOrgs();
  }, [authed]);

  useEffect(() => {
    if (authed && selectedOrgId) loadOrgDetails(selectedOrgId);
  }, [authed, selectedOrgId]);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const path = isRegister ? '/v1/auth/register' : '/v1/auth/login';
      const payload = isRegister
        ? { name, phone, password, role, preferred_language: 'en' }
        : { phone, password };
      const data = await apiFetch<any>(path, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSession(data.token, data.refresh_token);
      setAuthed(true);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDemo() {
    setError('');
    try {
      const data = await apiFetch<any>('/v1/auth/demo', { method: 'POST', body: '{}' });
      setSession(data.token, data.refresh_token);
      setAuthed(true);
    } catch (err: any) {
      if (String(err.message).includes('404')) {
        setError('Demo mode is disabled on this production server. Please Sign In or Create an Account (or set ENABLE_DEMO_MODE=true in Render).');
      } else {
        setError(err.message);
      }
    }
  }

  async function createOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setError('');
    try {
      const created = await apiFetch<any>('/v1/organizations', {
        method: 'POST',
        body: JSON.stringify({ name: newOrgName, org_type: newOrgType }),
      });
      setNewOrgName('');
      await loadOrgs();
      setSelectedOrgId(created.id);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function inviteWorker(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) return;
    setError('');
    try {
      await apiFetch(`/v1/organizations/${selectedOrgId}/invite`, {
        method: 'POST',
        body: JSON.stringify({ phone: invitePhone, role: inviteRole, daily_wage: Number(inviteWage) || 600 }),
      });
      setInvitePhone('');
      await loadOrgDetails(selectedOrgId);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function createSite(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) return;
    setError('');
    try {
      await apiFetch(`/v1/organizations/${selectedOrgId}/worksites`, {
        method: 'POST',
        body: JSON.stringify({ name: siteName, location: siteLocation }),
      });
      setSiteName('');
      setSiteLocation('');
      await loadOrgDetails(selectedOrgId);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function createAgreement(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) return;
    setError('');
    try {
      await apiFetch('/v1/wage-agreements', {
        method: 'POST',
        body: JSON.stringify({
          organization_id: selectedOrgId,
          worker_phone: agreePhone,
          wage_type: agreeType,
          rate_amount: Number(agreeRate) || 600,
        }),
      });
      setAgreePhone('');
      await loadOrgDetails(selectedOrgId);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function decideVerification(entryId: string, action: 'confirm' | 'dispute') {
    setError('');
    try {
      await apiFetch(`/v1/work-entries/${entryId}/${action}`, {
        method: 'POST',
        body: JSON.stringify({
          organization_id: selectedOrgId || null,
          reason: action === 'dispute' ? 'Flagged for wage/hours review' : 'Confirmed by manager',
        }),
      });
      await loadOrgDetails(selectedOrgId);
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (!authed) {
    return (
      <div style={{ maxWidth: 400, margin: '80px auto', padding: 24 }} className="card">
        <div className="brand" style={{ borderBottom: 'none' }}>
          BoloHisaab 2.0
          <small>Employer, Contractor &amp; Company Portal</small>
        </div>
        {error && <div className="error-box">{error}</div>}
        <form onSubmit={handleAuth} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {isRegister && (
            <>
              <input placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="employer">Employer</option>
                <option value="contractor">Contractor</option>
                <option value="company">Company</option>
              </select>
            </>
          )}
          <input placeholder="Mobile Number (10 digits)" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <input placeholder="Password (min 6 chars)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button className="btn" type="submit">{isRegister ? 'Create Account' : 'Sign In'}</button>
          <button className="btn-outline" type="button" onClick={handleDemo}>Explore Demo Workspace</button>
          <button
            type="button"
            onClick={() => { setIsRegister(!isRegister); setError(''); }}
            style={{ background: 'none', border: 'none', color: '#1B5E20', cursor: 'pointer', fontWeight: 700, marginTop: 4 }}
          >
            {isRegister ? 'Already have an account? Sign In' : 'New here? Create Employer / Contractor Account'}
          </button>
          <button className="btn-outline" type="button" onClick={onHome}>Back to Landing Page</button>
        </form>
      </div>
    );
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          BoloHisaab 2.0
          <small>Workforce Management</small>
        </div>
        <button className={`nav-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>Overview</button>
        <button className={`nav-btn ${tab === 'workers' ? 'active' : ''}`} onClick={() => setTab('workers')}>Workers &amp; Team</button>
        <button className={`nav-btn ${tab === 'worksites' ? 'active' : ''}`} onClick={() => setTab('worksites')}>Worksites</button>
        <button className={`nav-btn ${tab === 'agreements' ? 'active' : ''}`} onClick={() => setTab('agreements')}>Wage Agreements</button>
        <button className={`nav-btn ${tab === 'verifications' ? 'active' : ''}`} onClick={() => setTab('verifications')}>
          Verifications ({verifications.length})
        </button>
        <div style={{ marginTop: 'auto' }}>
          <button className="btn-outline" style={{ width: '100%' }} onClick={() => { clearSession(); setAuthed(false); }}>
            Sign Out
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <div className="row-gap">
            <select value={selectedOrgId} onChange={(e) => setSelectedOrgId(e.target.value)}>
              <option value="">Select Organization...</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.org_type} · {o.my_role})
                </option>
              ))}
            </select>
            <form onSubmit={createOrg} className="row-gap">
              <input placeholder="New Org / Company Name" value={newOrgName} onChange={(e) => setNewOrgName(e.target.value)} />
              <select value={newOrgType} onChange={(e) => setNewOrgType(e.target.value)}>
                <option value="employer">Employer</option>
                <option value="contractor">Contractor</option>
                <option value="company">Company</option>
              </select>
              <button className="btn" type="submit">Create Org</button>
            </form>
          </div>
        </div>

        {error && <div className="error-box">{error}</div>}

        {tab === 'overview' && (
          <>
            <div className="grid-4">
              <div className="card"><div className="kpi-val">{analytics?.total_workers ?? 0}</div><div className="kpi-lbl">Active Workers</div></div>
              <div className="card"><div className="kpi-val">{analytics?.active_worksites ?? 0}</div><div className="kpi-lbl">Active Worksites</div></div>
              <div className="card"><div className="kpi-val">₹{analytics?.confirmed_wages ?? 0}</div><div className="kpi-lbl">Confirmed Wages</div></div>
              <div className="card"><div className="kpi-val">{analytics?.pending_verifications ?? 0}</div><div className="kpi-lbl">Pending Verifications</div></div>
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Organization Summary</h3>
              <p style={{ color: '#4B5563', margin: 0 }}>
                Select or create an Employer, Contractor, or Company organization above to invite workers, manage worksites, set wage agreements, and verify worker-reported work entries.
              </p>
            </div>
          </>
        )}

        {tab === 'workers' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Invite &amp; Manage Workers</h3>
            <form onSubmit={inviteWorker} className="row-gap" style={{ marginBottom: 16 }}>
              <input placeholder="Worker Phone" value={invitePhone} onChange={(e) => setInvitePhone(e.target.value)} />
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                <option value="worker">Worker</option>
                <option value="supervisor">Supervisor</option>
                <option value="contractor">Contractor</option>
              </select>
              <input placeholder="Daily Wage (₹)" value={inviteWage} onChange={(e) => setInviteWage(e.target.value)} style={{ width: 130 }} />
              <button className="btn" type="submit">Add Member</button>
            </form>
            <table>
              <thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Daily Wage</th><th>Status</th></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}><td>{m.name}</td><td>{m.phone}</td><td>{m.role}</td><td>₹{m.daily_wage}</td><td>{m.status}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'worksites' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Worksites</h3>
            <form onSubmit={createSite} className="row-gap" style={{ marginBottom: 16 }}>
              <input placeholder="Worksite Name" value={siteName} onChange={(e) => setSiteName(e.target.value)} />
              <input placeholder="City / Locality" value={siteLocation} onChange={(e) => setSiteLocation(e.target.value)} />
              <button className="btn" type="submit">Add Worksite</button>
            </form>
            <table>
              <thead><tr><th>Name</th><th>Location</th><th>Status</th></tr></thead>
              <tbody>
                {worksites.map((s) => (
                  <tr key={s.id}><td>{s.name}</td><td>{s.location}</td><td>{s.status}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'agreements' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Wage Agreements</h3>
            <form onSubmit={createAgreement} className="row-gap" style={{ marginBottom: 16 }}>
              <input placeholder="Worker Phone" value={agreePhone} onChange={(e) => setAgreePhone(e.target.value)} />
              <select value={agreeType} onChange={(e) => setAgreeType(e.target.value)}>
                <option value="daily">Daily</option>
                <option value="hourly">Hourly</option>
                <option value="task">Task-based</option>
              </select>
              <input placeholder="Rate (₹)" value={agreeRate} onChange={(e) => setAgreeRate(e.target.value)} style={{ width: 120 }} />
              <button className="btn" type="submit">Set Agreement</button>
            </form>
            <table>
              <thead><tr><th>Worker</th><th>Type</th><th>Rate</th><th>Effective From</th><th>Status</th></tr></thead>
              <tbody>
                {agreements.map((a) => (
                  <tr key={a.id}><td>{a.worker_name}</td><td>{a.wage_type}</td><td>₹{a.rate_amount}</td><td>{a.effective_from}</td><td>{a.status}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'verifications' && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Mutual Work Verification Queue</h3>
            <table>
              <thead><tr><th>Worker</th><th>Date</th><th>Hours</th><th>Agreed Wage</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {verifications.map((v) => (
                  <tr key={v.id}>
                    <td>{v.worker_name}</td>
                    <td>{v.work_date}</td>
                    <td>{v.working_hours}h</td>
                    <td>₹{v.agreed_wage}</td>
                    <td>{v.verification_status}</td>
                    <td className="row-gap">
                      <button className="btn" onClick={() => decideVerification(v.id, 'confirm')}>Confirm</button>
                      <button className="btn-danger" onClick={() => decideVerification(v.id, 'dispute')}>Dispute</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
