import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { DEMO } from '../services/supabase.js';
import {
  getIncidentStats,
  getIncidents,
  INCIDENT_PAGE_SIZE,
  subscribeToIncidents,
} from '../services/incidents.js';
import '../styles/incidents.css';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
];

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All categories' },
  { value: 'theft', label: 'Theft' },
  { value: 'safety_threat', label: 'Safety threat' },
  { value: 'bullying', label: 'Bullying' },
  { value: 'sexual_harassment', label: 'Sexual harassment' },
];

const LOCATION_OPTIONS = [
  { value: 'all', label: 'All locations' },
  { value: 'aikol', label: 'AIKOL' },
  { value: 'celpad', label: 'CELPAD' },
  { value: 'kaed', label: 'KAED' },
  { value: 'kenms', label: 'KENMS' },
  { value: 'kict', label: 'KICT' },
  { value: 'kirkhs', label: 'KIRKHS' },
  { value: 'koe', label: 'KOE' },
  { value: 'koed', label: 'KOED' },
  { value: 'mh_al_faruq', label: 'Mahallah Al-Faruq' },
  { value: 'mh_ali_ibn_abi_talib', label: 'Mahallah Ali ibn Abi Talib' },
  { value: 'mh_aminah', label: 'Mahallah Aminah' },
  { value: 'mh_as_siddiq', label: 'Mahallah As-Siddiq' },
  { value: 'mh_asiah', label: 'Mahallah Asiah' },
  { value: 'mh_bilal_ibn_rabah', label: 'Mahallah Bilal ibn Rabah' },
  { value: 'mh_hafsah', label: 'Mahallah Hafsah' },
  { value: 'mh_ruqayyah', label: 'Mahallah Ruqayyah' },
  { value: 'mh_uthman_ibn_affan', label: 'Mahallah Uthman ibn Affan' },
  { value: 'mh_zubair_al_awwam', label: 'Mahallah Zubair Al-Awwam' },
  { value: 'other', label: 'Other' },
];

const STATUS_LABELS = {
  submitted: 'Submitted',
  under_review: 'Under review',
  in_progress: 'In progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

const CATEGORY_LABELS = Object.fromEntries(
  CATEGORY_OPTIONS.filter((item) => item.value !== 'all').map((item) => [item.value, item.label]),
);
const LOCATION_LABELS = Object.fromEntries(
  LOCATION_OPTIONS.filter((item) => item.value !== 'all').map((item) => [item.value, item.label]),
);

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function StatusBadge({ status }) {
  return (
    <span className={`incident-status incident-status--${status || 'unknown'}`}>
      <span className="incident-status__dot" />
      {STATUS_LABELS[status] ?? status ?? 'Unknown'}
    </span>
  );
}

function StatCard({ label, value, hint, icon, tone }) {
  return (
    <article className="inc-card">
      <div className={`inc-card__icon inc-card__icon--${tone}`}>
        <Icon name={icon} size={20} />
      </div>
      <div className="inc-card__content">
        <p>{label}</p>
        <strong>{value == null ? '—' : Number(value).toLocaleString('en-MY')}</strong>
        <span>{hint}</span>
      </div>
    </article>
  );
}

function EmptyState({ title, description }) {
  return (
    <div className="inc-empty">
      <div className="inc-empty__icon"><Icon name="inbox" size={22} /></div>
      <strong>{title}</strong>
      <span>{description}</span>
    </div>
  );
}

export default function IncidentsPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [location, setLocation] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const [nextStats, result] = await Promise.all([
        getIncidentStats(),
        getIncidents({ status, category, location, search, page }),
      ]);
      setStats(nextStats);
      setRows(result.rows);
      setTotal(result.total);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load incident reports.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status, category, location, search, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    const unsubscribe = subscribeToIncidents(() => void loadData({ quiet: true }));
    return unsubscribe;
  }, [loadData]);

  const pageCount = Math.max(1, Math.ceil(total / INCIDENT_PAGE_SIZE));
  const showingFrom = total === 0 ? 0 : (page - 1) * INCIDENT_PAGE_SIZE + 1;
  const showingTo = Math.min(page * INCIDENT_PAGE_SIZE, total);
  const activeFilterCount = useMemo(
    () => [status !== 'all', category !== 'all', location !== 'all', Boolean(search.trim())].filter(Boolean).length,
    [status, category, location, search],
  );

  function resetFilters() {
    setStatus('all');
    setCategory('all');
    setLocation('all');
    setSearch('');
    setPage(1);
  }

  return (
    <div className="incidents-page">
      <PageHeader
        title="Incident Management"
        subtitle="Review case submissions, assign officers and track incident progress."
        actions={(
          <button
            className="inc-button inc-button--secondary"
            type="button"
            onClick={() => loadData({ quiet: true })}
            disabled={refreshing}
          >
            <Icon name="refresh" size={16} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      />

      {DEMO && (
        <div className="inc-alert inc-alert--info" role="status">
          <Icon name="info" size={18} />
          <div><strong>Preview mode</strong><span>These are sample records for demonstration.</span></div>
        </div>
      )}

      {error && <div className="inc-alert inc-alert--error" role="alert">{error}</div>}

      <section className="inc-stats-grid" aria-label="Incident statistics">
        <StatCard label="Total cases" value={stats?.total} hint="All submitted reports" icon="file" tone="neutral" />
        <StatCard label="Submitted" value={stats?.submitted} hint="Awaiting review" icon="inbox" tone="pending" />
        <StatCard label="Under review" value={stats?.under_review} hint="Being assessed" icon="clock" tone="under-review" />
        <StatCard label="In progress" value={stats?.in_progress} hint="Being handled" icon="trend" tone="in-progress" />
        <StatCard label="Resolved" value={stats?.resolved} hint="Successfully closed" icon="check" tone="resolved" />
        <StatCard label="Rejected" value={stats?.rejected} hint="Not accepted" icon="alert" tone="rejected" />
      </section>

      <section className="inc-panel">
        <div className="inc-panel__head">
          <div>
            <h2>Case records</h2>
            <p>Search, filter and open individual incident cases.</p>
          </div>
          <span className="inc-record-count">{total.toLocaleString('en-MY')} records</span>
        </div>

        <div className="inc-toolbar">
          <label className="inc-search">
            <Icon name="search" size={17} />
            <span className="sr-only">Search by case ID or title</span>
            <input
              type="text"
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="Search case ID or incident title…"
            />
          </label>

          <div className="inc-filters">
            <label className="inc-select">
              <span className="sr-only">Filter by status</span>
              <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
                {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="inc-select">
              <span className="sr-only">Filter by category</span>
              <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
                {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="inc-select">
              <span className="sr-only">Filter by location</span>
              <select value={location} onChange={(event) => { setLocation(event.target.value); setPage(1); }}>
                {LOCATION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          </div>

          {activeFilterCount > 0 && (
            <button type="button" className="inc-clear" onClick={resetFilters}>Clear filters ({activeFilterCount})</button>
          )}
        </div>

        <div className="inc-table-wrap">
          <table className="inc-table">
            <thead>
              <tr>
                <th>Case ID</th><th>Incident</th><th>Location</th><th>Officer assigned</th><th>Date</th><th>Status</th><th><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7"><div className="inc-table-state">Loading case records…</div></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan="7"><EmptyState title="No reports found" description="Try changing the search or filter options." /></td></tr>
              ) : rows.map((report) => (
                <tr key={report.id}>
                  <td><div className="inc-table-primary"><strong>{report.case_id}</strong><span>Incident record</span></div></td>
                  <td><div className="inc-table-primary"><strong>{report.title || 'Untitled incident'}</strong><span>{CATEGORY_LABELS[report.category_code] ?? report.category_code ?? '—'}</span></div></td>
                  <td>{LOCATION_LABELS[report.location_code] ?? report.location_code ?? '—'}</td>
                  <td>{report.assigned_officer?.full_name ?? 'Unassigned'}</td>
                  <td>{formatDate(report.incident_at)}</td>
                  <td><StatusBadge status={report.status} /></td>
                  <td>
                    <button type="button" className="inc-open-button" onClick={() => navigate(`/incidents/${report.id}`)}>
                      Details <Icon name="chevron" size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="inc-pagination">
          <span>Showing {showingFrom}–{showingTo} of {total.toLocaleString('en-MY')} reports</span>
          <div className="inc-pagination__controls">
            <button type="button" className="inc-button inc-button--secondary" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
            <span>Page {page} of {pageCount}</span>
            <button type="button" className="inc-button inc-button--secondary" disabled={page >= pageCount || loading} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>Next</button>
          </div>
        </footer>
      </section>
    </div>
  );
}
