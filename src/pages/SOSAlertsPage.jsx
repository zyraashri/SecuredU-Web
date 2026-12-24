import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SOSMap from '../components/SOSMap.jsx';
import {
  addSosNote,
  assignSosOfficer,
  getSosAlerts,
  getSosHistory,
  getSosOfficers,
  updateSosStatus,
  updateSosEta,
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
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function timeAgo(value) {
  if (!value) return 'Time unavailable';
  const parsed = new Date(value).getTime();
  if (Number.isNaN(parsed)) return 'Time unavailable';
  const minutes = Math.max(0, Math.floor((Date.now() - parsed) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function shortId(value) {
  if (!value) return 'Unknown';
  const text = String(value);
  return text.length > 20 ? `${text.slice(0, 9)}…${text.slice(-5)}` : text;
}

function mapsUrl(alert) {
  if (alert.latitude == null || alert.longitude == null) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${alert.latitude},${alert.longitude}`)}`;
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
      <span className={`sos-stat__icon sos-stat__icon--${tone}`}><Icon name={icon} size={21} /></span>
      <div><p>{label}</p><strong>{value}</strong></div>
    </article>
  );
}

function LocationLink({ alert }) {
  const url = mapsUrl(alert);
  if (!url) return <span className="sos-muted">GPS coordinates unavailable</span>;
  return (
    <a className="sos-location-link" href={url} target="_blank" rel="noreferrer">
      <Icon name="pin" size={15} /> Open in Google Maps <Icon name="external" size={13} />
    </a>
  );
}

function toLocalDateTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function displayReference(alert) {
  if (alert?.reference_code) return alert.reference_code;
  const year = alert?.timestamp ? new Date(alert.timestamp).getFullYear() : new Date().getFullYear();
  return `SOS-${year}-${String(alert?.sosID || '').slice(-6).toUpperCase()}`;
}

function AlertDetails({ alert, officers, history, historyLoading, onClose, onUpdate, onAssign, onAddNote, onSaveEta, onLoadHistory, busyId }) {
  const [officerId, setOfficerId] = useState(alert?.response?.assigned_officer_id ?? '');
  const [assignmentNote, setAssignmentNote] = useState('');
  const [responseNote, setResponseNote] = useState('');
  const [etaValue, setEtaValue] = useState(toLocalDateTimeInput(alert?.response?.estimated_arrival_at));
  if (!alert) return null;

  const busy = busyId === alert.sosID;
  const canAcknowledge = alert.status === 'active';
  const canResolve = alert.status === 'acknowledged';
  const canCancel = ['active', 'acknowledged'].includes(alert.status);
  const locationUrl = mapsUrl(alert);

  return (
    <div className="sos-detail-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="sos-detail" role="dialog" aria-modal="true" aria-labelledby="sos-detail-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="sos-detail__header">
          <div><p className="sos-eyebrow">Emergency response record</p><h2 id="sos-detail-title">{displayReference(alert)}</h2></div>
          <button className="sos-icon-button" type="button" onClick={onClose} aria-label="Close details"><Icon name="close" size={20} /></button>
        </header>
        <div className="sos-detail__body">
          <div className="sos-detail__status"><StatusBadge status={alert.status} /><span>Triggered {timeAgo(alert.timestamp)}</span></div>
          <section className="sos-detail__section">
            <h3>Student information</h3>
            <dl className="sos-detail__facts">
              <div><dt>Student name</dt><dd>{alert.student?.full_name || 'Profile not found'}</dd></div>
              <div><dt>Phone number</dt><dd>{alert.student?.phone || 'Not provided'}</dd></div>
              <div><dt>Student account</dt><dd>{shortId(alert.user_id)}</dd></div>
              <div><dt>Alert reference</dt><dd>{displayReference(alert)}</dd></div>
            </dl>
          </section>
          <section className="sos-detail__section">
            <h3>Emergency location</h3>
            <p className="sos-detail__location-name">{alert.gpsLocation || 'Location not provided'}</p>
            <dl className="sos-detail__facts">
              <div><dt>Latitude</dt><dd>{alert.latitude ?? 'Unavailable'}</dd></div>
              <div><dt>Longitude</dt><dd>{alert.longitude ?? 'Unavailable'}</dd></div>
              <div><dt>GPS accuracy</dt><dd>{alert.accuracy_m != null ? `±${alert.accuracy_m} metres` : 'Unavailable'}</dd></div>
              <div><dt>Triggered at</dt><dd>{formatDate(alert.timestamp)}</dd></div>
            </dl>
            {locationUrl && <a className="sos-button sos-button--secondary sos-detail__map-link" href={locationUrl} target="_blank" rel="noreferrer"><Icon name="pin" size={16} /> Navigate with Google Maps <Icon name="external" size={14} /></a>}
            {alert.latitude != null && alert.longitude != null && <SOSMap alerts={[alert]} compact />}
          </section>
          <section className="sos-detail__section">
            <h3>Officer assignment</h3>
            {alert.officer ? (
              <div className="sos-assigned-officer"><span className="sos-assigned-officer__icon"><Icon name="shield" size={20} /></span><div><strong>{alert.officer.full_name}</strong><span>{alert.officer.role_title || 'OSEM officer'}</span></div><span className="sos-duty-pill">On duty</span></div>
            ) : <p className="sos-muted sos-no-officer">No officer assigned yet.</p>}
            {['active', 'acknowledged'].includes(alert.status) && (
              <div className="sos-assignment-form">
                <label htmlFor="sos-officer-select">Assign an on-duty officer</label>
                <select id="sos-officer-select" value={officerId} onChange={(event) => setOfficerId(event.target.value)}>
                  <option value="">Choose an officer</option>
                  {officers.map((officer) => <option key={officer.id} value={officer.id}>{officer.full_name} · {officer.role_title}</option>)}
                </select>
                <label htmlFor="sos-assignment-note">Assignment note <span>Optional</span></label>
                <textarea id="sos-assignment-note" rows={2} maxLength={1000} value={assignmentNote} onChange={(event) => setAssignmentNote(event.target.value)} placeholder="e.g. Campus patrol team is responding…" />
                <button className="sos-button sos-button--primary" type="button" disabled={busy || !officerId} onClick={() => onAssign(alert, officerId, assignmentNote, etaValue)}>{busy ? 'Saving…' : alert.officer ? 'Reassign officer' : 'Assign officer'}</button>
              </div>
            )}
          </section>
          <section className="sos-detail__section">
            <h3>Estimated arrival time</h3>
            <p className="sos-muted">Set an estimated OSEM arrival time. The student will receive a notification in SecureU.</p>
            <label htmlFor="sos-estimated-arrival">Expected arrival (Malaysia local time)</label>
            <input
              id="sos-estimated-arrival"
              type="datetime-local"
              value={etaValue}
              min={toLocalDateTimeInput(new Date().toISOString())}
              onChange={(event) => setEtaValue(event.target.value)}
              disabled={!['active', 'acknowledged'].includes(alert.status)}
              style={{ display: 'block', width: '100%', boxSizing: 'border-box', margin: '8px 0 12px', padding: '11px 12px', border: '1px solid #cbd5e1', borderRadius: '10px', font: 'inherit', color: '#172033', background: '#fff' }}
            />
            {alert.response?.estimated_arrival_at && (
              <p className="sos-muted">Current estimate: {formatDate(alert.response.estimated_arrival_at)}</p>
            )}
            <button
              className="sos-button sos-button--secondary"
              type="button"
              disabled={busy || !etaValue || !['active', 'acknowledged'].includes(alert.status)}
              onClick={() => onSaveEta(alert, etaValue)}
            >
              Send ETA update to student
            </button>
          </section>
          <section className="sos-detail__section">
            <h3>Response notes <span className="sos-optional">Optional</span></h3>
            <textarea className="sos-response-note" rows={3} maxLength={2000} value={responseNote} onChange={(event) => setResponseNote(event.target.value)} placeholder="Record observations or response updates…" />
            <button className="sos-button sos-button--secondary" type="button" disabled={busy || !responseNote.trim()} onClick={async () => { const saved = await onAddNote(alert, responseNote); if (saved) setResponseNote(''); }}>Save response note</button>
          </section>
          <section className="sos-detail__section">
            <div className="sos-history-heading"><h3>Alert activity history</h3><button type="button" className="sos-text-button" onClick={() => onLoadHistory(alert)}>Refresh history</button></div>
            {historyLoading ? <p className="sos-muted">Loading activity…</p> : history.length === 0 ? <p className="sos-muted">No response activity has been recorded yet.</p> : (
              <ol className="sos-history-list">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <span className="sos-history-list__dot" />
                    <div><strong>{entry.action === 'status_changed' ? `Status changed: ${entry.old_status} → ${entry.new_status}` : entry.action === 'officer_assigned' ? 'Officer assigned or reassigned' : 'Response note added'}</strong><span>{entry.officer?.full_name || 'OSEM response team'} · {formatDate(entry.created_at)}</span>{entry.note && <p>{entry.note}</p>}</div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <div className="sos-detail__actions">
            {canAcknowledge && <button className="sos-button sos-button--primary" type="button" disabled={busy} onClick={() => onUpdate(alert, 'acknowledged', etaValue)}>Acknowledge alert</button>}
            {canResolve && <button className="sos-button sos-button--success" type="button" disabled={busy} onClick={() => onUpdate(alert, 'resolved')}>Mark as resolved</button>}
            {canCancel && <button className="sos-button sos-button--danger-outline" type="button" disabled={busy} onClick={() => onUpdate(alert, 'cancelled')}>Cancel alert</button>}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function SOSAlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const applyRows = useCallback((rows) => {
    setAlerts(rows);
    setLastUpdated(new Date());
    setSelected((current) => current ? rows.find((row) => row.sosID === current.sosID) ?? null : null);
  }, []);

  const loadAlerts = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [rows, officerRows] = await Promise.all([getSosAlerts(), getSosOfficers()]);
      applyRows(rows);
      setOfficers(officerRows);
      return rows;
    } catch (loadError) {
      setError(loadError.message || 'Unable to load SOS alerts.');
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [applyRows]);

  // Keep the SOS page's table, map and counts fresh. GlobalSosMonitor in
  // MainLayout independently watches for incoming alerts on every route.
  useEffect(() => {
    let mounted = true;
    let inFlight = false;

    async function pollAlerts() {
      if (inFlight) return;
      inFlight = true;
      try {
        const [rows, officerRows] = await Promise.all([getSosAlerts(), getSosOfficers()]);
        if (!mounted) return;
        applyRows(rows);
        setOfficers(officerRows);
        setLastUpdated(new Date());
        setLoading(false);
      } catch (refreshError) {
        if (mounted) {
          setError(refreshError.message || 'Unable to refresh incoming SOS alerts.');
          setLoading(false);
        }
      } finally {
        inFlight = false;
      }
    }

    void pollAlerts();
    const intervalId = window.setInterval(pollAlerts, 5000);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, [applyRows]);

  const counts = useMemo(() => ({
    active: alerts.filter((alert) => alert.status === 'active').length,
    acknowledged: alerts.filter((alert) => alert.status === 'acknowledged').length,
    resolved: alerts.filter((alert) => alert.status === 'resolved').length,
    cancelled: alerts.filter((alert) => alert.status === 'cancelled').length,
    total: alerts.length,
  }), [alerts]);

  const visibleAlerts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return alerts.filter((alert) => {
      const matchesStatus = filter === 'all' || alert.status === filter;
      const matchesSearch = !term
        || String(alert.sosID).toLowerCase().includes(term)
        || String(alert.gpsLocation ?? '').toLowerCase().includes(term)
        || String(alert.user_id ?? '').toLowerCase().includes(term)
        || String(alert.student?.full_name ?? '').toLowerCase().includes(term)
        || String(alert.student?.phone ?? '').toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [alerts, filter, search]);

  async function handleUpdate(alert, nextStatus, etaValue = '') {
    const labels = { acknowledged: 'acknowledge this SOS alert', resolved: 'mark this SOS alert as resolved', cancelled: 'cancel this SOS alert' };
    if (!window.confirm(`Are you sure you want to ${labels[nextStatus]}?`)) return false;
    setBusyId(alert.sosID);
    setNotice('');
    setError('');
    try {
      const etaIso = etaValue ? new Date(etaValue).toISOString() : null;
      await updateSosStatus(alert.sosID, nextStatus, alert.status, etaIso);
      const rows = await loadAlerts({ quiet: true });
      if (rows) {
        const updated = rows.find((row) => row.sosID === alert.sosID);
        if (updated) setSelected(updated);
      }
      setNotice(`SOS alert ${nextStatus} successfully.`);
      return true;
    } catch (updateError) {
      setError(updateError.message || 'Unable to update this SOS alert.');
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function handleAssign(alert, officerId, note, etaValue = '') {
    setBusyId(alert.sosID);
    setError('');
    setNotice('');
    try {
      const etaIso = etaValue ? new Date(etaValue).toISOString() : null;
      await assignSosOfficer(alert.sosID, officerId, note, etaIso);
      const rows = await loadAlerts({ quiet: true });
      const updated = rows?.find((row) => row.sosID === alert.sosID);
      if (updated) setSelected(updated);
      setNotice('OSEM officer assigned successfully.');
    } catch (assignError) {
      setError(assignError.message || 'Unable to assign the officer.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveEta(alert, etaValue) {
    setBusyId(alert.sosID);
    setError('');
    setNotice('');
    try {
      const etaIso = new Date(etaValue).toISOString();
      await updateSosEta(alert.sosID, etaIso);
      const rows = await loadAlerts({ quiet: true });
      const updated = rows?.find((row) => row.sosID === alert.sosID);
      if (updated) setSelected(updated);
      setNotice('Estimated arrival time sent to the student.');
    } catch (etaError) {
      setError(etaError.message || 'Unable to update the estimated arrival time.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddNote(alert, note) {
    setBusyId(alert.sosID);
    setError('');
    try {
      await addSosNote(alert.sosID, note);
      await handleLoadHistory(alert);
      setNotice('Response note saved successfully.');
      return true;
    } catch (noteError) {
      setError(noteError.message || 'Unable to save the response note.');
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function handleLoadHistory(alert) {
    setHistoryLoading(true);
    try {
      const rows = await getSosHistory(alert.sosID);
      setHistory(rows);
    } catch (historyError) {
      setError(historyError.message || 'Unable to load alert history.');
    } finally {
      setHistoryLoading(false);
    }
  }


  function openDetails(alert) {
    setSelected(alert);
    setHistory([]);
    void handleLoadHistory(alert);
  }

  const mapAlerts = alerts.filter((alert) => ['active', 'acknowledged'].includes(alert.status));

  return (
    <div className="sos-page">
      <PageHeader
        title="SOS Alerts Management"
        subtitle="Monitor incoming student emergencies and coordinate OSEM responses in real time."
        actions={(
          <div className="sos-header-actions">
            <button className="sos-button sos-button--secondary" type="button" onClick={() => loadAlerts({ quiet: true })} disabled={refreshing || loading}>
              <Icon name="refresh" size={17} /> {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        )}
      />

      <div className="sos-stats">
        <Stat label="Active alerts" value={counts.active} tone="danger" icon="alert" />
        <Stat label="Acknowledged" value={counts.acknowledged} tone="warning" icon="clock" />
        <Stat label="Resolved" value={counts.resolved} tone="success" icon="shield" />
        <Stat label="Cancelled" value={counts.cancelled} tone="cancelled" icon="close" />
        <Stat label="Total alerts" value={counts.total} tone="total" icon="list" />
      </div>

      <section className="sos-panel sos-map-panel">
        <div className="sos-panel__heading"><div><h2>Live campus emergency map</h2><p>GPS positions for active and acknowledged demonstration alerts.</p></div><span className="sos-live-indicator"><i /> Live monitoring</span></div>
        <SOSMap alerts={mapAlerts} onSelect={openDetails} />
      </section>

      <section className="sos-panel">
        <div className="sos-panel__heading"><div><h2>Emergency alert queue</h2><p>Review student SOS alerts and coordinate the response.</p></div>{lastUpdated && <span className="sos-updated">Updated {lastUpdated.toLocaleTimeString()}</span>}</div>
        {notice && <p className="sos-message sos-message--success" role="status">{notice}</p>}
        {error && <div className="sos-message sos-message--error" role="alert"><div><strong>SOS management issue</strong><p>{error}</p></div><button className="sos-button sos-button--secondary" type="button" onClick={() => loadAlerts({ quiet: true })}>Try again</button></div>}
        <div className="sos-toolbar">
          <label className="sos-search"><Icon name="search" size={18} /><span className="sr-only">Search alerts</span><input type="search" placeholder="Search SOS ID, student, phone or location" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <div className="sos-filters" role="group" aria-label="Filter SOS alerts">
            {FILTERS.map((item) => <button key={item.value} className="sos-filter" type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}{item.value !== 'all' && <span>{alerts.filter((alert) => alert.status === item.value).length}</span>}</button>)}
          </div>
        </div>
        {loading ? <div className="sos-state"><span className="spinner" /> Loading SOS alerts…</div> : visibleAlerts.length === 0 ? (
          <div className="sos-empty"><span><Icon name="shield" size={27} /></span><strong>{error ? 'SOS alerts are unavailable' : 'No alerts found'}</strong><p>{error ? 'Resolve the connection issue and try again.' : 'There are no alerts matching this filter.'}</p></div>
        ) : (
          <div className="sos-table-wrap"><table className="sos-table"><thead><tr><th>SOS reference</th><th>Student</th><th>Emergency location</th><th>Received</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{visibleAlerts.map((alert) => <tr key={alert.sosID} className={alert.status === 'active' ? 'sos-row--active' : ''}>
              <td><strong className="sos-reference">{displayReference(alert)}</strong><span className="sos-secondary">{alert.accuracy_m != null ? `GPS ±${alert.accuracy_m}m` : 'GPS accuracy unavailable'}</span></td>
              <td><strong className="sos-reference">{alert.student?.full_name || 'Profile unavailable'}</strong><span className="sos-secondary">{alert.student?.phone || 'Phone not provided'}</span></td>
              <td><span className="sos-location">{alert.gpsLocation || 'Location not provided'}</span><LocationLink alert={alert} /></td>
              <td><span>{timeAgo(alert.timestamp)}</span><span className="sos-secondary">{formatDate(alert.timestamp)}</span></td>
              <td><StatusBadge status={alert.status} /></td>
              <td><button className="sos-view-button" type="button" onClick={() => openDetails(alert)}>View details <Icon name="chevron" size={15} /></button></td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>

      <AlertDetails
        key={selected?.sosID || 'no-selected-alert'}
        alert={selected}
        officers={officers}
        history={history}
        historyLoading={historyLoading}
        onClose={() => setSelected(null)}
        onUpdate={handleUpdate}
        onAssign={handleAssign}
        onAddNote={handleAddNote}
        onSaveEta={handleSaveEta}
        onLoadHistory={handleLoadHistory}
        busyId={busyId}
      />

    </div>
  );
}
