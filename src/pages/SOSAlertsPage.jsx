import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { DEMO } from '../services/supabase.js';
import {
  getSosAlerts,
  subscribeToSosAlerts,
  updateSosStatus,
} from '../services/sosAlerts.js';
import '../styles/sos.css';

const FILTERS = [
  { value: 'all', label: 'All alerts' },
  { value: 'active', label: 'Active' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'cancelled', label: 'Cancelled' },
];

const STATUS_LABELS = {
  active: 'Active',
  acknowledged: 'Acknowledged',
  resolved: 'Resolved',
  cancelled: 'Cancelled',
};

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function timeAgo(value) {
  if (!value) return 'Time unavailable';
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function shortId(value) {
  if (!value) return 'Unknown';
  return value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-5)}` : value;
}

function StatusBadge({ status }) {
  return (
    <span className={`sos-status sos-status--${status || 'unknown'}`}>
      <span className="sos-status__dot" />
      {STATUS_LABELS[status] ?? status ?? 'Unknown'}
    </span>
  );
}

function Stat({ label, value, tone, icon }) {
  return (
    <article className="sos-stat">
      <span className={`sos-stat__icon sos-stat__icon--${tone}`}>
        <Icon name={icon} size={21} />
      </span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </article>
  );
}

function LocationLink({ alert }) {
  const hasCoordinates =
    alert.latitude != null &&
    alert.longitude != null &&
    Number.isFinite(Number(alert.latitude)) &&
    Number.isFinite(Number(alert.longitude));

  if (hasCoordinates) {
    const url = `https://www.google.com/maps?q=${encodeURIComponent(
      `${alert.latitude},${alert.longitude}`,
    )}`;
    return (
      <a className="sos-location-link" href={url} target="_blank" rel="noreferrer">
        <Icon name="pin" size={15} />
        View map
      </a>
    );
  }

  return <span className="sos-muted">Coordinates unavailable</span>;
}

function AlertDetails({ alert, onClose, onUpdate, busyId }) {
  if (!alert) return null;

  const canAcknowledge = alert.status === 'active';
  const canResolve = alert.status === 'acknowledged';
  const busy = busyId === alert.sosID;

  return (
    <div className="sos-detail-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="sos-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sos-detail-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sos-detail__header">
          <div>
            <p className="sos-eyebrow">Emergency alert details</p>
            <h2 id="sos-detail-title">SOS alert</h2>
          </div>
          <button className="sos-icon-button" type="button" onClick={onClose} aria-label="Close details">
            <Icon name="close" size={20} />
          </button>
        </header>

        <div className="sos-detail__body">
          <div className="sos-detail__status">
            <StatusBadge status={alert.status} />
            <span>{timeAgo(alert.timestamp)}</span>
          </div>

          <dl className="sos-detail__facts">
            <div>
              <dt>SOS reference</dt>
              <dd>{alert.sosID}</dd>
            </div>
            <div>
              <dt>Student account reference</dt>
              <dd>{alert.user_id}</dd>
            </div>
            <div>
              <dt>Reported location</dt>
              <dd>{alert.gpsLocation || 'Location not provided'}</dd>
            </div>
            <div>
              <dt>Coordinates</dt>
              <dd>
                {alert.latitude != null && alert.longitude != null
                  ? `${alert.latitude}, ${alert.longitude}`
                  : 'Unavailable'}
              </dd>
            </div>
            <div>
              <dt>Received</dt>
              <dd>{formatDate(alert.timestamp)}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{formatDate(alert.updated_at)}</dd>
            </div>
          </dl>

          <LocationLink alert={alert} />

          {(canAcknowledge || canResolve) && (
            <div className="sos-detail__actions">
              {canAcknowledge && (
                <button
                  className="sos-button sos-button--primary"
                  type="button"
                  disabled={busy}
                  onClick={() => onUpdate(alert, 'acknowledged')}
                >
                  {busy ? 'Updating…' : 'Acknowledge alert'}
                </button>
              )}
              {canResolve && (
                <button
                  className="sos-button sos-button--success"
                  type="button"
                  disabled={busy}
                  onClick={() => onUpdate(alert, 'resolved')}
                >
                  {busy ? 'Updating…' : 'Mark as resolved'}
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default function SOSAlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadAlerts = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const rows = await getSosAlerts();
      setAlerts(rows);
      setLastUpdated(new Date());
      setSelected((current) => {
        if (!current) return current;
        return rows.find((row) => row.sosID === current.sosID) ?? null;
      });
    } catch (loadError) {
      setError(loadError.message || 'Unable to load SOS alerts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    getSosAlerts()
      .then((rows) => {
        if (!active) return;
        setAlerts(rows);
        setLastUpdated(new Date());
        setLoading(false);
        unsubscribe = subscribeToSosAlerts(() => {
          if (active) void loadAlerts({ quiet: true });
        });
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError.message || 'Unable to load SOS alerts.');
        setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadAlerts]);

  const counts = useMemo(() => ({
    active: alerts.filter((alert) => alert.status === 'active').length,
    acknowledged: alerts.filter((alert) => alert.status === 'acknowledged').length,
    resolved: alerts.filter((alert) => alert.status === 'resolved').length,
    total: alerts.length,
  }), [alerts]);

  const visibleAlerts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return alerts.filter((alert) => {
      const matchesStatus = filter === 'all' || alert.status === filter;
      const matchesSearch =
        !term ||
        String(alert.sosID).toLowerCase().includes(term) ||
        String(alert.gpsLocation ?? '').toLowerCase().includes(term) ||
        String(alert.user_id ?? '').toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [alerts, filter, search]);

  async function handleUpdate(alert, nextStatus) {
    const actionLabel = nextStatus === 'acknowledged' ? 'acknowledge this SOS alert' : 'mark this SOS alert as resolved';
    if (!window.confirm(`Are you sure you want to ${actionLabel}?`)) return;

    setBusyId(alert.sosID);
    setNotice('');
    setError('');

    try {
      const updated = await updateSosStatus(alert.sosID, nextStatus, alert.status);
      setAlerts((current) =>
        current.map((item) =>
          item.sosID === alert.sosID
            ? { ...item, status: updated.status, updated_at: updated.updated_at }
            : item,
        ),
      );
      setSelected((current) =>
        current?.sosID === alert.sosID
          ? { ...current, status: updated.status, updated_at: updated.updated_at }
          : current,
      );
      setNotice(
        DEMO
          ? 'Demo alert updated locally. No Supabase record was changed.'
          : `SOS alert ${nextStatus === 'acknowledged' ? 'acknowledged' : 'resolved'} successfully.`,
      );
    } catch (updateError) {
      setError(updateError.message || 'Unable to update this SOS alert.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="sos-page">
      <PageHeader
        title="SOS Alerts Management"
        subtitle="Monitor incoming student emergencies and coordinate OSEM responses."
        actions={
          <button
            className="sos-button sos-button--secondary"
            type="button"
            onClick={() => loadAlerts({ quiet: true })}
            disabled={refreshing || loading}
          >
            <Icon name="refresh" size={17} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        }
      />

      {DEMO && (
        <div className="sos-demo-banner" role="status">
          <Icon name="alert" size={18} />
          <div>
            <strong>Development preview</strong>
            <span>These are fictional sample alerts. Actions update this screen only, not Supabase.</span>
          </div>
        </div>
      )}

      <div className="sos-stats">
        <Stat label="Active alerts" value={counts.active} tone="danger" icon="alert" />
        <Stat label="Acknowledged" value={counts.acknowledged} tone="warning" icon="clock" />
        <Stat label="Resolved" value={counts.resolved} tone="success" icon="shield" />
        <Stat label="Total alerts" value={counts.total} tone="neutral" icon="list" />
      </div>

      <section className="sos-panel">
        <div className="sos-panel__heading">
          <div>
            <h2>Emergency alert queue</h2>
            <p>Review the latest SOS alerts submitted from the SecureU app.</p>
          </div>
          {lastUpdated && <span className="sos-updated">Updated {lastUpdated.toLocaleTimeString()}</span>}
        </div>

        {notice && <p className="sos-message sos-message--success" role="status">{notice}</p>}
        {error && (
          <div className="sos-message sos-message--error" role="alert">
            <div>
              <strong>Unable to access SOS alerts</strong>
              <p>{error}</p>
              {!DEMO && (
                <small>
                  Live access requires an authorised Supabase staff/admin session and matching
                  SELECT/UPDATE RLS policies. Do not use a service-role key in this website.
                </small>
              )}
            </div>
            <button className="sos-button sos-button--secondary" type="button" onClick={() => loadAlerts({ quiet: true })}>
              Try again
            </button>
          </div>
        )}

        <div className="sos-toolbar">
          <label className="sos-search">
            <Icon name="search" size={18} />
            <span className="sr-only">Search alerts</span>
            <input
              type="search"
              placeholder="Search SOS ID, location or student reference"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="sos-filters" role="group" aria-label="Filter SOS alerts">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                className="sos-filter"
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
                {item.value !== 'all' && (
                  <span>{alerts.filter((alert) => alert.status === item.value).length}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="sos-state"><span className="spinner" /> Loading SOS alerts…</div>
        ) : visibleAlerts.length === 0 ? (
          <div className="sos-empty">
            <span><Icon name="shield" size={27} /></span>
            <strong>{error ? 'SOS alerts are unavailable' : 'No alerts found'}</strong>
            <p>{error ? 'Resolve the access issue and try again.' : 'There are no alerts matching this filter.'}</p>
          </div>
        ) : (
          <div className="sos-table-wrap">
            <table className="sos-table">
              <thead>
                <tr>
                  <th>SOS reference</th>
                  <th>Location</th>
                  <th>Received</th>
                  <th>Status</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleAlerts.map((alert) => (
                  <tr key={alert.sosID}>
                    <td>
                      <strong className="sos-reference">{shortId(alert.sosID)}</strong>
                      <span className="sos-secondary">Student: {shortId(alert.user_id)}</span>
                    </td>
                    <td>
                      <span className="sos-location">{alert.gpsLocation || 'Location not provided'}</span>
                      <LocationLink alert={alert} />
                    </td>
                    <td>
                      <span>{timeAgo(alert.timestamp)}</span>
                      <span className="sos-secondary">{formatDate(alert.timestamp)}</span>
                    </td>
                    <td><StatusBadge status={alert.status} /></td>
                    <td>
                      <button
                        className="sos-view-button"
                        type="button"
                        onClick={() => setSelected(alert)}
                      >
                        View details <Icon name="chevron" size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AlertDetails
        alert={selected}
        onClose={() => setSelected(null)}
        onUpdate={handleUpdate}
        busyId={busyId}
      />
    </div>
  );
}
