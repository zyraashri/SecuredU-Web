import { useCallback, useEffect, useState } from 'react';
import Card from '../components/Card.jsx';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import RiskMap from '../components/RiskMap.jsx';
import { getPublicDashboardData } from '../services/publicDashboard.js';
import '../styles/dashboard.css';

const REFRESH_INTERVAL_MS = 30_000;
const EMPTY_HEAT = [];

function displayCount(value) {
  if (value === null || value === undefined) return '—';
  return Number(value).toLocaleString('en-MY');
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
  });
}

function formatUpdatedAt(value) {
  if (!value) return 'Not updated yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not updated yet';
  return date.toLocaleTimeString('en-MY', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatCard({ icon, label, value, helper, tone }) {
  return (
    <article className="dashboard-stat">
      <span className={`dashboard-stat__icon dashboard-stat__icon--${tone}`}>
        <Icon name={icon} size={21} />
      </span>
      <span className="dashboard-stat__content">
        <span className="dashboard-stat__label">{label}</span>
        <strong className="dashboard-stat__value">{value}</strong>
        <span className="dashboard-stat__helper">{helper}</span>
      </span>
    </article>
  );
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

function EmptyState({ title, description, icon = 'shield' }) {
  return (
    <div className="dashboard-empty">
      <span><Icon name={icon} size={24} /></span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
    </div>
  );
}

function StatusRow({ label, value, total, tone }) {
  const numericValue = Number(value ?? 0) || 0;
  const percentage = total > 0
    ? Math.min(100, (numericValue / total) * 100)
    : 0;

  return (
    <div className="dashboard-status-row">
      <div className="dashboard-status-row__label">
        <span>{label}</span>
        <strong>{displayCount(numericValue)}</strong>
      </div>
      <div className="dashboard-progress" aria-hidden="true">
        <span
          className={`dashboard-progress__fill dashboard-progress__fill--${tone}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function ActivityTable({ items, loading }) {
  if (!items.length) {
    return (
      <EmptyState
        title={loading ? 'Loading recent activity…' : 'Recent activity is unavailable'}
        description="Daily aggregate activity will appear here when available."
        icon="inbox"
      />
    );
  }

  return (
    <div className="dashboard-table-wrap">
      <table className="dashboard-table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Activity</th>
            <th scope="col" className="dashboard-table__numeric">Reports</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
              <tr key={item.date ?? item.day}>
                <td className="dashboard-table__date">{formatDate(item.date)}</td>
                <td>
                  <span className="dashboard-activity-type">
                    <i aria-hidden="true" />
                    Incident reports recorded
                  </span>
                </td>
                <td className="dashboard-table__numeric dashboard-table__count">
                  {displayCount(item.value ?? 0)}
                </td>
              </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadDashboard = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);

    try {
      const result = await getPublicDashboardData();
      setDashboard(result);
      setLastUpdated(result.summary.generatedAt ?? new Date().toISOString());
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const refresh = async (quiet = false) => {
      if (!active) return;
      await loadDashboard({ quiet });
    };

    void refresh();
    const timer = window.setInterval(() => {
      void refresh(true);
    }, REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadDashboard]);

  const summary = dashboard?.summary ?? null;
  const zones = dashboard?.zones ?? [];
  const weeklyActivity = summary?.weeklyActivity ?? [];
  const dateLabel = new Date().toLocaleDateString('en-MY', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const incidentTotal = summary?.totalCases ?? 0;
  const sosTotal = summary?.totalSosAlerts ?? 0;

  return (
    <div className="dashboard-page">
      <PageHeader
        title="Campus safety overview"
        subtitle="Monitor campus incidents, emergency alerts and response activity in one place."
        actions={
          <div className="dashboard-header-actions">
            <span className={`dashboard-data-chip ${error ? 'dashboard-data-chip--pending' : 'dashboard-data-chip--live'}`}>
              <span />
              {error ? 'Connection issue' : summary ? 'Live data' : 'Connecting'}
            </span>
            <button
              className="dashboard-button dashboard-button--secondary"
              type="button"
              onClick={() => loadDashboard({ quiet: true })}
              disabled={refreshing || loading}
              title="Refresh dashboard data"
            >
              <Icon name="refresh" size={16} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        }
      />

      {error && (
        <div className="dashboard-setup-notice" role="alert">
          <Icon name="alert" size={18} />
          <div>
            <strong>Unable to load live dashboard data.</strong>
            <p>{error}</p>
            <button
              className="dashboard-inline-retry"
              type="button"
              onClick={() => loadDashboard()}
            >
              Try again
            </button>
          </div>
        </div>
      )}

      <div className="dashboard-date-row">
        <span><Icon name="clock" size={15} /> {dateLabel}</span>
        <span>
          {loading && !summary ? 'Loading dashboard…' : `Updated ${formatUpdatedAt(lastUpdated)}`}
          {' · Refreshes every 30 seconds'}
        </span>
      </div>

      <section className="dashboard-stats" aria-label="Campus incident overview">
        <StatCard
          icon="list"
          label="Total cases"
          value={summary ? displayCount(summary.totalCases ?? 0) : '—'}
          helper="All submitted reports"
          tone="teal"
        />
        <StatCard
          icon="alert"
          label="Total SOS alerts"
          value={summary ? displayCount(summary.totalSosAlerts ?? 0) : '—'}
          helper="All recorded emergency alerts"
          tone="danger"
        />
        <StatCard
          icon="clock"
          label="Pending cases"
          value={summary ? displayCount(summary.pendingCases ?? 0) : '—'}
          helper="Submitted and under review"
          tone="warning"
        />
        <StatCard
          icon="shield"
          label="Resolved cases"
          value={summary ? displayCount(summary.resolvedCases ?? 0) : '—'}
          helper="Successfully closed reports"
          tone="success"
        />
      </section>

      <Card className="dashboard-panel dashboard-map-panel">
        <PanelHeading
          title="Campus incident map"
          subtitle="Aggregated incident concentration by campus area over the last 90 days."
          action={<span className="dashboard-map-tag"><i /> Area-level view</span>}
        />
        <div className="dashboard-map-wrap">
          {zones.length ? (
            <RiskMap heat={EMPTY_HEAT} zones={zones}>
              <div className="dashboard-map-label">
                <span className="dashboard-map-label__dot" />
                IIUM Gombak campus
              </div>
            </RiskMap>
          ) : (
            <div className="dashboard-map-fallback">
              <span><Icon name="map" size={28} /></span>
              <strong>{loading ? 'Loading campus map…' : 'Campus map data unavailable'}</strong>
              <p>
                {dashboard?.mapError
                  ? 'The prediction map could not be loaded. Check that a forecast has been generated.'
                  : 'Map locations will appear when aggregated prediction data is available.'}
              </p>
            </div>
          )}
        </div>
        <div className="dashboard-map-footer">
          <span><i className="dashboard-map-key dashboard-map-key--high" /> Higher concentration</span>
          <span><i className="dashboard-map-key dashboard-map-key--medium" /> Moderate concentration</span>
          <span><i className="dashboard-map-key dashboard-map-key--low" /> Lower concentration</span>
          <span className="dashboard-map-footnote">Area-level markers; no student GPS points.</span>
        </div>
      </Card>

      <section className="dashboard-content-grid">
        <Card className="dashboard-panel dashboard-activity-panel">
          <PanelHeading
            title="Recent incident activity"
            subtitle="Daily report totals for the last seven days."
          />
          <ActivityTable items={weeklyActivity} loading={loading} />
        </Card>

        <div className="dashboard-side-stack">
          <Card className="dashboard-panel">
            <PanelHeading
              title="Incident status"
              subtitle="Current distribution of submitted reports."
            />
            {summary ? (
              <div className="dashboard-status-summary">
                <StatusRow
                  label="Submitted"
                  value={summary.submittedCases ?? 0}
                  total={incidentTotal}
                  tone="warning"
                />
                <StatusRow
                  label="Under review"
                  value={summary.underReviewCases ?? 0}
                  total={incidentTotal}
                  tone="warning"
                />
                <StatusRow
                  label="In progress"
                  value={summary.inProgressCases ?? 0}
                  total={incidentTotal}
                  tone="danger"
                />
                <StatusRow
                  label="Resolved"
                  value={summary.resolvedCases ?? 0}
                  total={incidentTotal}
                  tone="success"
                />
                <StatusRow
                  label="Rejected"
                  value={summary.rejectedCases ?? 0}
                  total={incidentTotal}
                  tone="muted"
                />
              </div>
            ) : (
              <EmptyState title={loading ? 'Loading incident statistics…' : 'Incident statistics unavailable'} />
            )}
          </Card>

          <Card className="dashboard-panel dashboard-sos-panel">
            <PanelHeading
              title="SOS alert status"
              subtitle="Aggregate emergency alert counts."
            />
            {summary ? (
              <div className="dashboard-status-summary">
                <StatusRow
                  label="Active"
                  value={summary.activeSosAlerts ?? 0}
                  total={sosTotal}
                  tone="danger"
                />
                <StatusRow
                  label="Acknowledged"
                  value={summary.acknowledgedSosAlerts ?? 0}
                  total={sosTotal}
                  tone="warning"
                />
                <StatusRow
                  label="Resolved"
                  value={summary.resolvedSosAlerts ?? 0}
                  total={sosTotal}
                  tone="success"
                />
                <StatusRow
                  label="Cancelled"
                  value={summary.cancelledSosAlerts ?? 0}
                  total={sosTotal}
                  tone="muted"
                />
              </div>
            ) : (
              <EmptyState title={loading ? 'Loading SOS statistics…' : 'SOS statistics unavailable'} />
            )}
          </Card>
        </div>
      </section>

      <div className="dashboard-footer-note">
        <Icon name="info" size={15} />
        <span>
          Dashboard figures are aggregated. Individual student identities, report descriptions,
          uploaded evidence and exact emergency coordinates are not displayed here.
        </span>
      </div>
    </div>
  );
}
