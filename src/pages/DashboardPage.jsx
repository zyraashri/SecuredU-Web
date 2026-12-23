import { useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../components/Card.jsx';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import RiskMap from '../components/RiskMap.jsx';
import { DEMO } from '../services/supabase.js';
import '../styles/dashboard.css';

// Fictional campus records used only when VITE_DEMO=true in development.
const DEMO_METRICS = {
  totalCases: 150,
  activeSos: 1,
  pendingCases: 41,
  resolvedCases: 47,
  inProgressCases: 62,
};

const DEMO_INCIDENTS = [
  { id: 'C150', title: 'Stalking Me on My Way to Class', category: 'Safety Threat', status: 'In Progress', location: 'KOE' },
  { id: 'C149', title: 'Motorcycle is Missing', category: 'Theft', status: 'Pending', location: 'KICT' },
  { id: 'C148', title: 'Laptop Being Stolen', category: 'Theft', status: 'Pending', location: 'Mahallah Hafsah' },
  { id: 'C147', title: 'Unwanted Advances During Jogging', category: 'Sexual Harassment', status: 'In Progress', location: 'Mahallah Al-Faruq' },
  { id: 'C146', title: 'Verbal Abuse in My Room', category: 'Bullying', status: 'In Progress', location: 'Mahallah Asma' },
  { id: 'C145', title: 'Transporter Inappropriate Behavior', category: 'Sexual Harassment', status: 'In Progress', location: 'CELPAD' },
  { id: 'C144', title: 'Stalking Me on My Way to Mahallah', category: 'Sexual Harassment', status: 'Resolved', location: 'Mahallah Asiah' },
];

const DEMO_HEAT = [
  [3.2565, 101.7325, 0.95],
  [3.2561, 101.7331, 0.72],
  [3.2558, 101.7321, 0.65],
  [3.2530, 101.7352, 0.78],
  [3.2524, 101.7347, 0.58],
  [3.2510, 101.7345, 0.85],
  [3.2552, 101.7360, 0.48],
  [3.2548, 101.7365, 0.42],
  [3.2503, 101.7332, 0.36],
  [3.2571, 101.7354, 0.52],
];

const DEMO_ZONES = [
  { name: 'Mahallah Ruqayyah', lat: 3.2565, lng: 101.7325 },
  { name: 'KAED', lat: 3.2510, lng: 101.7345 },
  { name: 'Mahallah Aminah', lat: 3.2552, lng: 101.7360 },
];

const DEMO_ACTIVITY = [
  { title: 'New SOS alert received', detail: 'Mahallah Ruqayyah · SOS-001', time: '4 min ago', tone: 'danger' },
  { title: 'Incident moved to In Progress', detail: 'Case C146 · Verbal Abuse', time: '28 min ago', tone: 'warning' },
  { title: 'Incident marked as resolved', detail: 'Case C144 · Safety report', time: '1 hr ago', tone: 'success' },
];

const WEEKLY_ACTIVITY = [
  { day: 'Mon', value: 24 },
  { day: 'Tue', value: 31 },
  { day: 'Wed', value: 28 },
  { day: 'Thu', value: 42 },
  { day: 'Fri', value: 35 },
  { day: 'Sat', value: 46 },
  { day: 'Sun', value: 38 },
];

function StatCard({ icon, label, value, helper, tone, to }) {
  const content = (
    <>
      <span className={`dashboard-stat__icon dashboard-stat__icon--${tone}`}>
        <Icon name={icon} size={21} />
      </span>
      <span className="dashboard-stat__content">
        <span className="dashboard-stat__label">{label}</span>
        <strong className="dashboard-stat__value">{value}</strong>
        <span className="dashboard-stat__helper">{helper}</span>
      </span>
      <span className="dashboard-stat__arrow" aria-hidden="true">
        <Icon name="chevron" size={17} />
      </span>
    </>
  );

  return to ? (
    <Link className="dashboard-stat" to={to} aria-label={`${label}: ${value}. Open ${label.toLowerCase()}`}>
      {content}
    </Link>
  ) : (
    <article className="dashboard-stat">{content}</article>
  );
}

function StatusBadge({ status }) {
  const tone = status === 'Resolved' ? 'success' : status === 'Pending' ? 'danger' : 'warning';
  return <span className={`dashboard-status dashboard-status--${tone}`}>{status}</span>;
}

function PanelHeading({ title, subtitle, action }) {
  return (
    <div className="dashboard-panel__heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyPreview({ children }) {
  return (
    <div className="dashboard-empty">
      <span><Icon name="shield" size={25} /></span>
      <strong>{children}</strong>
    </div>
  );
}

export default function DashboardPage() {
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const metrics = DEMO ? DEMO_METRICS : null;
  const incidents = DEMO ? DEMO_INCIDENTS : [];
  const activeSos = DEMO ? {
    reference: 'DEMO-SOS-001',
    location: 'Mahallah Ruqayyah, IIUM Gombak',
    received: '4 minutes ago',
  } : null;

  const dateLabel = new Date().toLocaleDateString('en-MY', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  return (
    <div className="dashboard-page">
      <PageHeader
        title="Campus safety overview"
        subtitle="A clear view of incidents, emergency alerts and campus response activity."
        actions={
          <div className="dashboard-header-actions">
            <span className={`dashboard-data-chip ${DEMO ? 'dashboard-data-chip--demo' : 'dashboard-data-chip--pending'}`}>
              <span />{DEMO ? 'Demo data' : 'Live data not connected'}
            </span>
            <button
              className="dashboard-button dashboard-button--secondary"
              type="button"
              onClick={() => setLastUpdated(new Date())}
              title="Refresh preview timestamp"
            >
              <Icon name="refresh" size={16} /> Refresh
            </button>
          </div>
        }
      />

      {DEMO ? (
        <div className="dashboard-demo-notice" role="status">
          <Icon name="alert" size={17} />
          <span><strong>Development preview:</strong> all figures, incidents and map points on this page are fictional sample data. No Supabase records are being read or changed.</span>
        </div>
      ) : (
        <div className="dashboard-setup-notice" role="status">
          <Icon name="alert" size={18} />
          <div>
            <strong>Live dashboard integration is not connected yet.</strong>
            <p>To preview the dashboard with sample content, set <code>VITE_DEMO=true</code> in <code>.env.local</code> and restart the Vite development server. Live database metrics will be connected after the OSEM session and reporting permissions are agreed.</p>
          </div>
        </div>
      )}

      <div className="dashboard-date-row">
        <span><Icon name="clock" size={15} /> {dateLabel}</span>
        <span>Updated {lastUpdated.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>

      <section className="dashboard-stats" aria-label="Incident overview">
        <StatCard icon="list" label="Total cases" value={metrics?.totalCases ?? '—'} helper="All submitted reports" tone="teal" to="/incidents" />
        <StatCard icon="alert" label="Active SOS alerts" value={metrics?.activeSos ?? '—'} helper="Require OSEM attention" tone="danger" to="/sos-alerts" />
        <StatCard icon="clock" label="Pending cases" value={metrics?.pendingCases ?? '—'} helper="Awaiting review" tone="warning" to="/incidents" />
        <StatCard icon="shield" label="Resolved cases" value={metrics?.resolvedCases ?? '—'} helper="Successfully closed" tone="success" to="/incidents" />
      </section>

      <section className="dashboard-primary-grid">
        <Card className="dashboard-panel dashboard-map-panel">
          <PanelHeading
            title="Campus incident map"
            subtitle="Incident concentration across IIUM Gombak campus."
            action={<Link className="dashboard-text-link" to="/heatmap">Open heat map <Icon name="chevron" size={14} /></Link>}
          />
          <div className="dashboard-map-wrap">
            <RiskMap heat={DEMO ? DEMO_HEAT : []} zones={DEMO ? DEMO_ZONES : []}>
              <div className="dashboard-map-label">
                <span className="dashboard-map-label__dot" /> IIUM Gombak Campus
              </div>
            </RiskMap>
          </div>
          <div className="dashboard-map-footer">
            <span><i className="dashboard-map-key dashboard-map-key--low" /> Lower activity</span>
            <span><i className="dashboard-map-key dashboard-map-key--medium" /> Moderate activity</span>
            <span><i className="dashboard-map-key dashboard-map-key--high" /> Higher activity</span>
          </div>
        </Card>

        <Card className="dashboard-panel dashboard-emergency-panel">
          <PanelHeading
            title="Emergency response"
            subtitle="SOS alerts that need attention."
            action={<span className="dashboard-live-label"><i /> {DEMO ? 'Preview' : 'Not connected'}</span>}
          />
          {activeSos ? (
            <div className="dashboard-emergency-card">
              <div className="dashboard-emergency-card__top">
                <span className="dashboard-emergency-icon"><Icon name="alert" size={20} /></span>
                <span className="dashboard-emergency-pill">Active SOS</span>
              </div>
              <p className="dashboard-emergency-card__title">New emergency alert</p>
              <p className="dashboard-emergency-card__location"><Icon name="pin" size={15} /> {activeSos.location}</p>
              <div className="dashboard-emergency-card__meta">
                <span>{activeSos.reference}</span>
                <span>{activeSos.received}</span>
              </div>
              <Link to="/sos-alerts" className="dashboard-button dashboard-button--danger">
                Open SOS alert queue <Icon name="chevron" size={16} />
              </Link>
            </div>
          ) : (
            <EmptyPreview>Live SOS alerts will appear here once the OSEM data connection is enabled.</EmptyPreview>
          )}
          <div className="dashboard-emergency-footer">
            <div><span>Active</span><strong>{metrics?.activeSos ?? '—'}</strong></div>
            <div><span>Acknowledged</span><strong>{DEMO ? 1 : '—'}</strong></div>
            <div><span>Resolved</span><strong>{DEMO ? 1 : '—'}</strong></div>
          </div>
        </Card>
      </section>

      <section className="dashboard-secondary-grid">
        <Card className="dashboard-panel dashboard-incidents-panel">
          <PanelHeading
            title="Recent incident feed"
            subtitle="Latest reports submitted through the SecureU application."
            action={<Link className="dashboard-text-link" to="/incidents">View all <Icon name="chevron" size={14} /></Link>}
          />
          {incidents.length ? (
            <div className="dashboard-table-wrap">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>Case ID</th>
                    <th>Incident</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Location</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((incident) => (
                    <tr key={incident.id}>
                      <td className="dashboard-case-id">{incident.id}</td>
                      <td className="dashboard-incident-title">{incident.title}</td>
                      <td>{incident.category}</td>
                      <td><StatusBadge status={incident.status} /></td>
                      <td>{incident.location}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyPreview>Incident reports will appear here when the live reports connection is added.</EmptyPreview>
          )}
        </Card>

        <div className="dashboard-side-stack">
          <Card className="dashboard-panel">
            <PanelHeading title="Case status overview" subtitle="Current sample case distribution." />
            <div className="dashboard-status-summary">
              {[
                { label: 'Pending', value: DEMO ? 41 : 0, tone: 'danger' },
                { label: 'In progress', value: DEMO ? 62 : 0, tone: 'warning' },
                { label: 'Resolved', value: DEMO ? 47 : 0, tone: 'success' },
              ].map((item) => {
                const percent = DEMO ? (item.value / DEMO_METRICS.totalCases) * 100 : 0;
                return (
                  <div className="dashboard-status-row" key={item.label}>
                    <div className="dashboard-status-row__label"><span>{item.label}</span><strong>{DEMO ? item.value : '—'}</strong></div>
                    <div className="dashboard-progress"><span className={`dashboard-progress__fill dashboard-progress__fill--${item.tone}`} style={{ width: `${percent}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="dashboard-panel dashboard-weekly-panel">
            <PanelHeading title="Weekly activity" subtitle="Illustrative report volume by day." />
            {DEMO ? (
              <div className="dashboard-weekly-chart" role="img" aria-label="Sample weekly report volume: Monday 24, Tuesday 31, Wednesday 28, Thursday 42, Friday 35, Saturday 46, Sunday 38.">
                {WEEKLY_ACTIVITY.map((item) => (
                  <div className="dashboard-weekly-bar" key={item.day}>
                    <span className="dashboard-weekly-bar__value">{item.value}</span>
                    <span className="dashboard-weekly-bar__track"><i style={{ height: `${(item.value / 50) * 100}%` }} /></span>
                    <span className="dashboard-weekly-bar__day">{item.day}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyPreview>Activity trends will appear when reporting data is connected.</EmptyPreview>
            )}
          </Card>
        </div>
      </section>

      <Card className="dashboard-panel dashboard-activity-panel">
        <PanelHeading title="Recent response activity" subtitle="A quick timeline of important monitoring updates." />
        {DEMO ? (
          <div className="dashboard-activity-list">
            {DEMO_ACTIVITY.map((item) => (
              <div className="dashboard-activity-item" key={item.title}>
                <span className={`dashboard-activity-item__icon dashboard-activity-item__icon--${item.tone}`}>
                  <Icon name={item.tone === 'danger' ? 'alert' : item.tone === 'success' ? 'shield' : 'clock'} size={16} />
                </span>
                <div className="dashboard-activity-item__body">
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
                <time>{item.time}</time>
              </div>
            ))}
          </div>
        ) : (
          <EmptyPreview>Response history will appear here when the activity feed is connected.</EmptyPreview>
        )}
      </Card>
    </div>
  );
}
