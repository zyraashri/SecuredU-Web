import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import {
  assignIncidentOfficer,
  getIncidentDetails,
  INCIDENT_STATUS_LABELS,
  updateIncidentStatus,
} from '../services/incidents.js';
import '../styles/incidents.css';
import '../styles/incident-details.css';

const CATEGORY_LABELS = {
  theft: 'Theft',
  safety_threat: 'Safety threat',
  bullying: 'Bullying',
  sexual_harassment: 'Sexual harassment',
};

const LOCATION_LABELS = {
  aikol: 'AIKOL',
  celpad: 'CELPAD',
  kaed: 'KAED',
  kenms: 'KENMS',
  kict: 'KICT',
  kirkhs: 'KIRKHS',
  koe: 'KOE',
  koed: 'KOED',
  mh_al_faruq: 'Mahallah Al-Faruq',
  mh_ali_ibn_abi_talib: 'Mahallah Ali ibn Abi Talib',
  mh_aminah: 'Mahallah Aminah',
  mh_as_siddiq: 'Mahallah As-Siddiq',
  mh_asiah: 'Mahallah Asiah',
  mh_bilal_ibn_rabah: 'Mahallah Bilal ibn Rabah',
  mh_hafsah: 'Mahallah Hafsah',
  mh_ruqayyah: 'Mahallah Ruqayyah',
  mh_uthman_ibn_affan: 'Mahallah Uthman ibn Affan',
  mh_zubair_al_awwam: 'Mahallah Zubair Al-Awwam',
  other: 'Other',
};

const MAIN_STAGES = [
  { status: 'submitted', title: 'Report Submitted', description: 'The incident report has been received.' },
  { status: 'under_review', title: 'Under Review', description: 'OSEM is reviewing the submitted report.' },
  { status: 'in_progress', title: 'In Progress', description: 'The case is being handled by the assigned team.' },
  { status: 'resolved', title: 'Resolved', description: 'The incident case has been resolved.' },
];

const NEXT_ACTIONS = {
  submitted: ['under_review'],
  under_review: ['in_progress', 'rejected'],
  in_progress: ['resolved'],
  resolved: [],
  rejected: [],
};

function formatDate(value, withTime = true) {
  if (!value) return 'Date not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not recorded';
  return date.toLocaleString('en-MY', withTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return 'Size unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatusBadge({ status }) {
  return (
    <span className={`incident-status incident-status--${status || 'unknown'}`}>
      <span className="incident-status__dot" />
      {INCIDENT_STATUS_LABELS[status] ?? status ?? 'Unknown'}
    </span>
  );
}

function EvidenceItem({ item }) {
  const extension = item.file_name?.split('.').pop()?.toLowerCase() ?? '';
  const isImage = item.kind === 'photo' || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extension);
  const isPdf = extension === 'pdf';

  return (
    <article className="case-evidence-item">
      <div className="case-evidence-item__preview">
        {isImage && item.signedUrl ? (
          <a href={item.signedUrl} target="_blank" rel="noreferrer">
            <img src={item.signedUrl} alt={item.file_name || 'Incident evidence'} />
          </a>
        ) : (
          <div className={`case-file-icon ${isPdf ? 'case-file-icon--pdf' : ''}`}>
            <Icon name={isImage ? 'image' : 'file'} size={24} />
          </div>
        )}
      </div>
      <div className="case-evidence-item__info">
        <strong title={item.file_name}>{item.file_name || 'Unnamed attachment'}</strong>
        <span>{isPdf ? 'PDF document' : isImage ? 'Image attachment' : 'File attachment'} · {formatBytes(item.size_bytes)}</span>
      </div>
      {item.signedUrl ? (
        <a className="case-text-link" href={item.signedUrl} target="_blank" rel="noreferrer">Open file <Icon name="external" size={14} /></a>
      ) : <span className="case-muted-small">Preview unavailable</span>}
    </article>
  );
}

function ProgressTimeline({ report }) {
  const isRejected = report.status === 'rejected';
  const stages = isRejected
    ? [
      MAIN_STAGES[0],
      MAIN_STAGES[1],
      { status: 'rejected', title: 'Rejected', description: 'The submission was reviewed and not accepted.' },
    ]
    : MAIN_STAGES;
  const currentIndex = stages.findIndex((stage) => stage.status === report.status);
  const historyByStatus = useMemo(
    () => Object.fromEntries((report.status_history ?? []).map((entry) => [entry.new_status, entry])),
    [report.status_history],
  );

  return (
    <div className="case-timeline">
      {stages.map((stage, index) => {
        const complete = currentIndex >= 0 && index <= currentIndex;
        const history = historyByStatus[stage.status];
        const timestamp = history?.created_at || (stage.status === 'submitted' ? report.created_at : null);
        return (
          <div className={`case-timeline__step ${complete ? 'is-complete' : ''} ${stage.status === report.status ? 'is-current' : ''}`} key={stage.status}>
            <div className="case-timeline__marker">
              {complete ? <Icon name="check" size={15} /> : <span />}
            </div>
            <div className="case-timeline__content">
              <div className="case-timeline__title-row">
                <strong>{stage.title}</strong>
                {stage.status === report.status && <span className="case-current-label">Current stage</span>}
                {complete && stage.status !== report.status && <span className="case-complete-label">Completed</span>}
                {!complete && <span className="case-pending-label">Upcoming</span>}
              </div>
              <p>{stage.description}</p>
              {timestamp && <time>{formatDate(timestamp)}</time>}
              {history?.notes && <div className="case-stage-note"><span>Stage note</span>{history.notes}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ErrorMessage({ children }) {
  return <div className="inc-alert inc-alert--error" role="alert">{children}</div>;
}

export default function IncidentDetailsPage() {
  const { id } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [stageNotes, setStageNotes] = useState('');
  const [assignmentNotes, setAssignmentNotes] = useState('');
  const [officerSearch, setOfficerSearch] = useState('');

  const reload = useCallback(async () => {
    const nextReport = await getIncidentDetails(id);
    setReport(nextReport);
    setOfficerSearch(nextReport.assigned_officer?.full_name ?? '');
  }, [id]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const nextReport = await getIncidentDetails(id);
        if (active) {
          setReport(nextReport);
          setOfficerSearch(nextReport.assigned_officer?.full_name ?? '');
        }
      } catch (loadError) {
        if (active) setError(loadError.message || 'Unable to load this incident case.');
      } finally {
        if (active) setLoading(false);
      }
    };
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id]);

  const nextActions = report ? NEXT_ACTIONS[report.status] ?? [] : [];
  const availableOfficers = (report?.officers ?? []).filter(
    (officer) => officer.is_active
      && (officer.duty_status === 'on_duty' || officer.id === report?.assigned_officer_id),
  );
  const officerNameMatches = availableOfficers.find(
    (officer) => officer.full_name.trim().toLocaleLowerCase() === officerSearch.trim().toLocaleLowerCase(),
  );
  const hasInvalidOfficerName = Boolean(officerSearch.trim()) && !officerNameMatches;

  async function handleStatusChange(nextStatus) {
    if (!report || busy) return;
    const label = INCIDENT_STATUS_LABELS[nextStatus] ?? nextStatus;
    const confirmMessage = nextStatus === 'rejected'
      ? 'Reject this report? This is a final case outcome.'
      : `Move this case to ${label}?`;
    if (!window.confirm(confirmMessage)) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateIncidentStatus(report.id, nextStatus, stageNotes);
      setStageNotes('');
      await reload();
      setNotice(`Case status updated to ${label}.`);
    } catch (updateError) {
      setError(updateError.message || 'Unable to update the case status.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignment() {
    if (!report || busy) return;
    if (officerSearch.trim() && !officerNameMatches) {
      setError('Enter the exact full name of an active on-duty officer.');
      return;
    }
    const officerIdToSave = officerNameMatches?.id ?? '';
    if (!officerIdToSave && !report.assigned_officer_id) {
      setError('Enter or choose an officer before saving the assignment.');
      return;
    }
    const action = officerIdToSave ? 'assign or reassign this case' : 'remove the current officer assignment';
    if (!window.confirm(`Are you sure you want to ${action}?`)) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await assignIncidentOfficer(report.id, officerIdToSave, assignmentNotes);
      setAssignmentNotes('');
      await reload();
      setNotice(officerIdToSave ? 'Officer assignment saved.' : 'Officer assignment removed.');
    } catch (assignmentError) {
      setError(assignmentError.message || 'Unable to save the officer assignment.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="case-details-page"><div className="case-loading"><Icon name="refresh" size={20} /> Loading case details…</div></div>;
  }

  if (!report) {
    return (
      <div className="case-details-page">
        <PageHeader title="Incident Case Details" subtitle="Review the selected incident report." />
        <ErrorMessage>{error || 'This incident could not be found.'}</ErrorMessage>
        <Link className="inc-button inc-button--secondary case-back-button" to="/incidents"><Icon name="chevron" size={15} /> Back to cases</Link>
      </div>
    );
  }

  return (
    <div className="case-details-page">
      <PageHeader
        title="Incident Case Details"
        subtitle="Review the report, assign an officer and update the case through its workflow."
        actions={(
          <Link className="inc-button inc-button--secondary case-back-button" to="/incidents">
            <Icon name="chevron" size={15} /> Back to cases
          </Link>
        )}
      />

      {notice && <div className="inc-alert inc-alert--success" role="status">{notice}</div>}
      {error && <ErrorMessage>{error}</ErrorMessage>}

      <section className="case-detail-hero">
        <div>
          <span className="case-eyebrow">Case reference</span>
          <h2>{report.case_id}</h2>
          <h3>{report.title || 'Untitled incident'}</h3>
          <div className="case-hero-meta">
            <StatusBadge status={report.status} />
            <span>Submitted {formatDate(report.created_at)}</span>
          </div>
        </div>
        <div className="case-hero-symbol"><Icon name="file" size={28} /></div>
      </section>

      <div className="case-details-grid">
        <div className="case-details-main">
          <section className="case-panel">
            <div className="case-panel__heading"><div><h2>Incident information</h2><p>Details submitted with this report.</p></div></div>
            <div className="case-information-grid">
              <div className="case-information-item"><span>Category</span><strong>{CATEGORY_LABELS[report.category_code] ?? report.category_code ?? '—'}</strong></div>
              <div className="case-information-item"><span>Location</span><strong>{LOCATION_LABELS[report.location_code] ?? report.location_code ?? '—'}</strong></div>
              <div className="case-information-item"><span>Incident date & time</span><strong>{formatDate(report.incident_at)}</strong></div>
              <div className="case-information-item">
                <span>Reporter name</span>
                <strong>{report.reporter_profile?.full_name || report.contact_name || 'Not provided'}</strong>
                {report.reporter_profile?.user_type && (
                  <small className="case-field-hint">
                    {report.reporter_profile.user_type.charAt(0).toUpperCase() + report.reporter_profile.user_type.slice(1)}
                  </small>
                )}
              </div>
              <div className="case-information-item"><span>Contact email</span><strong>{report.contact_email || 'Not provided'}</strong></div>
            </div>
            <div className="case-description-block"><span>Description</span><p>{report.description || 'No description was provided.'}</p></div>
          </section>

          <section className="case-panel">
            <div className="case-panel__heading"><div><h2>Evidence & attachments</h2><p>{report.evidence?.length ?? 0} file(s) attached to this report.</p></div></div>
            {report.evidence?.length ? (
              <div className="case-evidence-list">{report.evidence.map((item) => <EvidenceItem key={item.id} item={item} />)}</div>
            ) : <div className="case-empty-evidence"><Icon name="file" size={22} /><strong>No evidence attached</strong><span>This report has no uploaded files.</span></div>}
          </section>

          <section className="case-panel">
            <div className="case-panel__heading"><div><h2>Case progress</h2><p>Each stage must be completed before moving to the next one.</p></div><StatusBadge status={report.status} /></div>
            <ProgressTimeline report={report} />
            {nextActions.length > 0 ? (
              <div className="case-stage-action">
                <label htmlFor="case-stage-notes">Stage notes <span>Optional</span></label>
                <textarea
                  id="case-stage-notes"
                  rows={3}
                  value={stageNotes}
                  onChange={(event) => setStageNotes(event.target.value)}
                  placeholder="Add notes about the review or action taken at this stage…"
                />
                <div className="case-action-buttons">
                  {nextActions.map((nextStatus) => (
                    <button
                      type="button"
                      key={nextStatus}
                      className={`inc-button ${nextStatus === 'rejected' ? 'inc-button--danger' : nextStatus === 'resolved' ? 'inc-button--success' : 'inc-button--primary'}`}
                      disabled={busy || (nextStatus === 'in_progress' && !report.assigned_officer_id)}
                      onClick={() => void handleStatusChange(nextStatus)}
                    >
                      {busy ? 'Saving…' : nextStatus === 'under_review' ? 'Start review' : nextStatus === 'in_progress' ? 'Mark review complete & start case' : nextStatus === 'resolved' ? 'Mark as resolved' : 'Reject report'}
                    </button>
                  ))}
                </div>
                {report.status === 'under_review' && (
                  <p className="case-action-hint">
                    A report can be rejected after review. To move it to In Progress, first assign an on-duty officer.
                  </p>
                )}
              </div>
            ) : (
              <div className="case-final-state"><Icon name="check" size={18} /> This case has reached a final status. Its progress history is retained below.</div>
            )}
            <div className="case-history-list">
              <h3>Status history</h3>
              {report.status_history?.length ? report.status_history.map((entry) => (
                <article className="case-history-entry" key={entry.id}>
                  <div className="case-history-entry__dot" />
                  <div><strong>{INCIDENT_STATUS_LABELS[entry.new_status] ?? entry.new_status}</strong><time>{formatDate(entry.created_at)}</time>{entry.notes && <p>{entry.notes}</p>}</div>
                </article>
              )) : <p className="case-muted-small">No status history has been recorded yet.</p>}
            </div>
          </section>
        </div>

        <aside className="case-details-side">
          <section className="case-panel case-assignment-panel">
            <div className="case-panel__heading"><div><h2>Officer assignment</h2><p>Choose an on-duty officer responsible for this case.</p></div></div>
            {report.assigned_officer ? (
              <div className="case-assigned-officer">
                <div className="case-officer-avatar"><Icon name="shield" size={20} /></div>
                <div><strong>{report.assigned_officer.full_name}</strong><span>{report.assigned_officer.role_title || 'OSEM Officer'}</span></div>
                <span className="case-duty-pill">{report.assigned_officer.duty_status === 'on_duty' ? 'On duty' : 'Off duty'}</span>
              </div>
            ) : (
              <div className="case-unassigned"><Icon name="user" size={20} /><strong>No officer assigned</strong><span>Assign an on-duty officer to take responsibility for this case.</span></div>
            )}
            <div className="case-form-field">
              <label htmlFor="case-officer-name">Officer name</label>
              <input
                id="case-officer-name"
                type="text"
                value={officerSearch}
                onChange={(event) => setOfficerSearch(event.target.value)}
                placeholder="Enter officer name…"
                autoComplete="off"
                spellCheck={false}
                style={{
                  width: '100%',
                  minHeight: '48px',
                  padding: '12px 14px',
                  border: '1px solid var(--border-color, #d7dddc)',
                  borderRadius: '12px',
                  background: 'var(--surface, #fff)',
                  color: 'inherit',
                  font: 'inherit',
                }}
              />
            </div>
            <div className="case-form-field">
              <label htmlFor="case-assignment-notes">Assignment note <span>Optional</span></label>
              <textarea id="case-assignment-notes" rows={3} value={assignmentNotes} onChange={(event) => setAssignmentNotes(event.target.value)} placeholder="e.g. Assigning this case to the campus patrol team…" />
            </div>
            <button
              type="button"
              className="inc-button inc-button--primary case-full-button"
              disabled={
                busy
                || hasInvalidOfficerName
                || (!officerNameMatches && !report.assigned_officer_id)
                || (officerNameMatches?.id ?? '') === (report.assigned_officer_id ?? '')
              }
              onClick={() => void handleAssignment()}
            >
              <Icon name="shield" size={16} />
              {busy
                ? 'Saving…'
                : hasInvalidOfficerName
                  ? 'Enter a valid officer name'
                  : officerNameMatches
                    ? report.assigned_officer_id ? 'Reassign officer' : 'Assign officer'
                    : report.assigned_officer_id ? 'Unassign officer' : 'Assign officer'}
            </button>
            <div className="case-assignment-history">
              <h3>Assignment history</h3>
              {report.assignment_history?.length ? report.assignment_history.map((entry) => (
                <article className="case-assignment-entry" key={entry.id}>
                  <strong>{entry.new_officer?.full_name ?? 'Officer unassigned'}</strong>
                  <time>{formatDate(entry.created_at)}</time>
                  {entry.notes && <p>{entry.notes}</p>}
                </article>
              )) : <p className="case-muted-small">No assignment changes recorded yet.</p>}
            </div>
          </section>

          <section className="case-panel case-quick-facts">
            <h2>Case summary</h2>
            <div><span>Case ID</span><strong>{report.case_id}</strong></div>
            <div><span>Submitted</span><strong>{formatDate(report.created_at, false)}</strong></div>
            <div><span>Evidence files</span><strong>{report.evidence?.length ?? 0}</strong></div>
            <div><span>Current status</span><strong><StatusBadge status={report.status} /></strong></div>
          </section>
        </aside>
      </div>
    </div>
  );
}
