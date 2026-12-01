import React from 'react';

interface LandingProps {
  onNavigate: (path: string) => void;
}

export default function LandingPage({ onNavigate }: LandingProps) {
  const features = [
    { title: 'Voice-Based Work Recording', desc: 'Speak naturally about your workday, hours, and wages without typing complex forms.' },
    { title: '9 Indian Languages', desc: 'Built for Telugu, Hindi, English, Tamil, Kannada, Marathi, Bengali, Gujarati, and Malayalam.' },
    { title: 'Daily Wage Tracking', desc: 'Instant calculation of agreed wages, partial payments, advances, and pending dues.' },
    { title: 'Payment History', desc: 'Clear timeline of Cash, UPI, and Bank payments received across contractors.' },
    { title: 'Employer Acknowledgement', desc: 'Mutual verification workflow so workers and employers share a trusted record.' },
    { title: 'Digital Wage Ledger', desc: 'Portable personal khata with downloadable CSV statements and Digital Worker ID.' },
    { title: 'AI Wage Insights', desc: 'Ask questions in plain language, scan receipts, and detect duplicate entries.' },
    { title: 'Offline-First Queue', desc: 'Save entries even with weak site connectivity; syncs automatically when online.' },
  ];

  return (
    <div className="landing-root">
      <nav className="landing-nav">
        <div className="landing-brand" onClick={() => onNavigate('/')}>
          <img src="/logo.png" alt="BoloHisaab Logo" />
          <span>BoloHisaab</span>
        </div>
        <div className="row-gap">
          <a href="#features" className="nav-link">Features</a>
          <a href="#how-it-works" className="nav-link">How It Works</a>
          <a href="#trust" className="nav-link">Trust</a>
          <button className="btn-outline" onClick={() => onNavigate('/portal')}>Employer Portal</button>
          <button className="btn" onClick={() => onNavigate('/admin')}>Admin</button>
        </div>
      </nav>

      <header className="hero">
        <div className="hero-copy">
          <span className="hero-pill">Voice-First Workforce &amp; Wage Platform</span>
          <h1>Your Work. Your Wages. Your Voice.</h1>
          <p className="hero-sub">
            Every working day matters. Every rupee counts. BoloHisaab helps India&apos;s construction and daily-wage workers record their work, track wages, and manage payments using their own voice.
          </p>
          <div className="row-gap" style={{ marginTop: 20 }}>
            <button className="btn btn-lg" onClick={() => onNavigate('/portal')}>Get Started</button>
            <a href="#features" className="btn-outline btn-lg" style={{ textDecoration: 'none' }}>Explore Features</a>
          </div>
          <div className="hero-stats">
            <div><strong>9</strong><span>Indian Languages</span></div>
            <div><strong>100%</strong><span>Confirm Before Save</span></div>
            <div><strong>0</strong><span>Hidden Calculations</span></div>
          </div>
        </div>

        <div className="hero-art" aria-label="Worker recording daily wage with voice and digital ledger">
          <svg viewBox="0 0 420 320" className="worker-svg">
            <rect x="20" y="20" width="380" height="280" rx="20" fill="#F1F8E9" stroke="#C8E6C9" strokeWidth="2" />
            {/* Construction Worker with Safety Helmet */}
            <circle cx="120" cy="145" r="34" fill="#E6B89C" />
            <path d="M84 134 C84 102, 156 102, 156 134 Z" fill="#D97706" />
            <rect x="78" y="132" width="84" height="8" rx="4" fill="#B45309" />
            <path d="M72 245 C72 195, 168 195, 168 245 Z" fill="#1B5E20" />
            {/* Microphone & Animated Voice Waves */}
            <rect x="176" y="128" width="16" height="30" rx="8" fill="#1B5E20" />
            <path d="M168 148 C168 166, 200 166, 200 148" fill="none" stroke="#1B5E20" strokeWidth="3" />
            <line x1="184" y1="164" x2="184" y2="180" stroke="#1B5E20" strokeWidth="3" />
            <path d="M208 134 Q218 143 208 152" fill="none" stroke="#2E7D32" strokeWidth="3" className="wave wave-1" />
            <path d="M218 126 Q232 143 218 160" fill="none" stroke="#4CAF50" strokeWidth="3" className="wave wave-2" />
            {/* Digital Wage Ledger Card */}
            <g className="ledger-float">
              <rect x="238" y="65" width="142" height="175" rx="12" fill="#FFFFFF" stroke="#A5D6A7" strokeWidth="2" />
              <rect x="252" y="82" width="114" height="24" rx="6" fill="#E8F5E9" />
              <text x="309" y="98" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1B5E20">Digital Khata</text>
              <text x="254" y="128" fontSize="10" fill="#4B5563">Today • 8 Hours</text>
              <text x="254" y="150" fontSize="15" fontWeight="800" fill="#1B5E20">Agreed: ₹600</text>
              <text x="254" y="172" fontSize="12" fontWeight="700" fill="#2E7D32">Received: ₹400</text>
              <text x="254" y="192" fontSize="12" fontWeight="700" fill="#D97706">Pending: ₹200</text>
              <rect x="254" y="206" width="110" height="22" rx="6" fill="#1B5E20" />
              <text x="309" y="221" textAnchor="middle" fontSize="10" fontWeight="700" fill="#FFFFFF">✓ Confirmed</text>
            </g>
          </svg>
        </div>
      </header>

      <section id="features" className="section">
        <div className="section-head">
          <h2>Built for Real Work, Not Complex Paperwork</h2>
          <p>Every feature is designed for clarity, dignity of labour, and practical daily use.</p>
        </div>
        <div className="feature-grid">
          {features.map((f) => (
            <div key={f.title} className="feature-card">
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="section section-tint">
        <div className="section-head">
          <h2>How It Works</h2>
          <p>Three simple steps from spoken work update to verified wage history.</p>
        </div>
        <div className="grid-3">
          <div className="step-card"><span className="step-num">1</span><h3>Speak About Your Work</h3><p>Tap the large mic button and speak naturally in Telugu, Hindi, or English.</p></div>
          <div className="step-card"><span className="step-num">2</span><h3>Confirm Recorded Details</h3><p>Review parsed date, hours, agreed wage, and received pay before saving.</p></div>
          <div className="step-card"><span className="step-num">3</span><h3>Track Wages &amp; Payments</h3><p>See daily totals, pending balance, and employer confirmations anytime.</p></div>
        </div>
      </section>

      <section className="section">
        <div className="grid-2">
          <div className="card">
            <h2>For Workers</h2>
            <ul>
              <li>Maintain a portable history of workdays and sites</li>
              <li>Track partial payments, advances, and pending wages</li>
              <li>Review records without relying on fragile paper slips</li>
              <li>Control what is shared with employers or marketplaces</li>
            </ul>
          </div>
          <div className="card">
            <h2>For Employers &amp; Contractors</h2>
            <ul>
              <li>Manage multiple worksites, teams, and wage agreements</li>
              <li>Verify worker-reported entries with auditable transparency</li>
              <li>Track labour expenses and outstanding balances clearly</li>
              <li>Maintain organized, dispute-resistant payment histories</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="trust" className="section section-tint">
        <div className="section-head">
          <h2>Trust, Privacy &amp; Transparency</h2>
          <p>BoloHisaab never modifies financial records silently. Workers own their personal records and consent to sharing. Protected admin controls enforce strict role-based access and auditable permanent deletion.</p>
        </div>
      </section>

      <footer className="landing-cta">
        <h2>Your Work Deserves to Be Recorded.</h2>
        <p>Start managing workdays, wages, and payments with clarity.</p>
        <div className="row-gap" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button className="btn btn-lg" style={{ background: '#FFFFFF', color: '#1B5E20' }} onClick={() => onNavigate('/portal')}>
            Open Employer Portal
          </button>
          <button className="btn-outline btn-lg" style={{ borderColor: '#FFFFFF', color: '#FFFFFF', background: 'transparent' }} onClick={() => onNavigate('/admin')}>
            Admin Control Center
          </button>
        </div>
      </footer>
    </div>
  );
}
