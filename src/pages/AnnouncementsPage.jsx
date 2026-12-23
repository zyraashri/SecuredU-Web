import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelScheduleAnnouncement,
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  publishAnnouncement,
  scheduleAnnouncement,
  unpublishAnnouncement,
  updateAnnouncement,
} from '../services/announcements.js';
import '../styles/announcements.css';

const CATEGORIES = [
  { value: 'general', label: 'General' },
  { value: 'safety_alert', label: 'Safety Alert' },
  { value: 'campus_event', label: 'Campus Event' },
  { value: 'emergency', label: 'Emergency' },
  { value: 'maintenance', label: 'Maintenance' },
];

const EMPTY_FORM = {
  title: '',
  message: '',
  category: 'general',
  scheduledAt: '',
  is_published: false,
};

const MALAYSIA_TIME_ZONE = 'Asia/Kuala_Lumpur';

function getMalaysiaDateTimeInput(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MALAYSIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);

  const part = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`;
}

function malaysiaInputToIso(value) {
  if (!value) return null;

  // datetime-local has no timezone. Explicitly interpret it as Malaysia UTC+8.
  const date = new Date(`${value}:00+08:00`);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Please choose a valid scheduled date and time.');
  }

  return date.toISOString();
}

function isoToMalaysiaInput(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return getMalaysiaDateTimeInput(date);
}

function formatDate(value) {
  if (!value) return 'Not available';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Invalid date';

  return new Intl.DateTimeFormat('en-MY', {
    timeZone: MALAYSIA_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getStatus(item) {
  if (item.is_published) return 'published';
  if (item.scheduled_at) return 'scheduled';
  return 'draft';
}

function getCategoryLabel(value) {
  return CATEGORIES.find((category) => category.value === value)?.label
    || String(value || 'general').replaceAll('_', ' ');
}

function AnnouncementSuccessModal({ announcement, onClose }) {
  const notifiedCount = Number(announcement.notifiedCount) || 0;

  return (
    <div
      className="announcement-success-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="announcement-success-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="announcement-success-title"
        aria-describedby="announcement-success-description"
      >
        <button
          type="button"
          className="announcement-success-modal__close"
          onClick={onClose}
          aria-label="Close publication confirmation"
        >
          ×
        </button>

        <div className="announcement-success-modal__content">
          <div className="announcement-success-modal__icon" aria-hidden="true">
            <span>✓</span>
          </div>

          <span className="announcement-success-modal__eyebrow">
            OSEM MANAGEMENT
          </span>
          <h2 id="announcement-success-title">Announcement published!</h2>
          <p id="announcement-success-description">
            Your announcement is now published for SecureU students.
          </p>

          <div className="announcement-success-modal__details">
            <span className="announcement-success-modal__details-label">
              PUBLICATION DETAILS
            </span>
            <strong className="announcement-success-modal__announcement-title">
              {announcement.title}
            </strong>
            <span className="announcement-success-modal__category">
              <span aria-hidden="true">📣</span>
              {getCategoryLabel(announcement.category)}
            </span>
            <div className="announcement-success-modal__notification">
              <span className="announcement-success-modal__notification-icon" aria-hidden="true">
                🔔
              </span>
              <span>
                <strong>{notifiedCount.toLocaleString('en-MY')}</strong>
                <small>
                  {notifiedCount === 1 ? 'student notification created' : 'student notifications created'}
                </small>
              </span>
            </div>
          </div>

          <div className="announcement-success-modal__status">
            <span aria-hidden="true">✓</span>
            Published successfully
          </div>

          <button
            type="button"
            className="announcement-success-modal__done"
            onClick={onClose}
          >
            Done
          </button>

          <span className="announcement-success-modal__footer">
            SecureU · OSEM Management System
          </span>
        </div>
      </section>
    </div>
  );
}

function AnnouncementForm({ initial, saving, onClose, onSave }) {
  const formElementRef = useRef(null);

  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...initial,
    scheduledAt: initial.scheduledAt || isoToMalaysiaInput(initial.scheduled_at),
  }));
  const [actionError, setActionError] = useState('');
  const [actionMode, setActionMode] = useState('');
  const [showSchedule, setShowSchedule] = useState(Boolean(initial.scheduled_at));
  const isEditingPublished = Boolean(initial.id && initial.is_published);
  

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setActionError('');
  }

 function requestClose() {
  if (saving) return;

  const confirmed = window.confirm(
    'Discard this announcement? Any unsaved changes will be lost.'
  );

  if (!confirmed) return;

  onClose();
}

  async function submit(mode) {
    if (saving) return;
    if (!formElementRef.current?.reportValidity()) return;

    if (mode === 'schedule') {
      if (!form.scheduledAt) {
        setActionError('Choose a date and time before scheduling this announcement.');
        return;
      }

      try {
        const selectedTime = new Date(`${form.scheduledAt}:00+08:00`).getTime();
        if (!Number.isFinite(selectedTime) || selectedTime <= Date.now()) {
          setActionError('The scheduled date and time must be in the future (Malaysia time).');
          return;
        }
      } catch {
        setActionError('Please choose a valid scheduled date and time.');
        return;
      }
    }

    setActionMode(mode);
    setActionError('');
    await onSave(
      {
        title: form.title.trim(),
        message: form.message.trim(),
        category: form.category,
        scheduledAt: form.scheduledAt,
        hasExistingSchedule: Boolean(initial.scheduled_at),
        isPublished: isEditingPublished,
      },
      mode,
    );
    setActionMode('');
  }

  return (
    <div
      className="announcement-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <form
        ref={formElementRef}
        className="announcement-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit('draft');
        }}
      >
        <div className="announcement-form__header">
          <div className="announcement-form__heading">
            <span className="announcement-eyebrow">📣 OSEM MANAGEMENT</span>
            <h2>{initial.id ? 'Edit announcement' : 'Create announcement'}</h2>
            <p>Share important information with SecureU students.</p>
          </div>
          <button
            type="button"
            className="announcement-close"
            onClick={onClose}
            aria-label="Close announcement form"
            disabled={saving}
          >
            ×
          </button>
        </div>

        <div className="announcement-form__body">
          <label htmlFor="announcement-title">Announcement title</label>
          <input
            id="announcement-title"
            value={form.title}
            onChange={(event) => change('title', event.target.value)}
            placeholder="e.g. Campus Safety Awareness"
            maxLength={180}
            required
          />

          <label htmlFor="announcement-category">Category</label>
          <select
            id="announcement-category"
            value={form.category}
            onChange={(event) => change('category', event.target.value)}
          >
            {CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>

          <label htmlFor="announcement-message">Announcement message</label>
          <textarea
            id="announcement-message"
            value={form.message}
            onChange={(event) => change('message', event.target.value)}
            placeholder="Write the announcement details for students..."
            rows={6}
            maxLength={10000}
            required
          />

          <span className="announcement-character-count">
            {form.message.length.toLocaleString('en-MY')}/10,000 characters
          </span>

          {!isEditingPublished && showSchedule && (
            <div className="announcement-schedule-panel">
              <div className="announcement-schedule-panel__heading">
                <span className="announcement-schedule-panel__icon" aria-hidden="true">◷</span>
                <div>
                  <strong>Schedule publication</strong>
                  <p>Choose when this announcement should be published.</p>
                </div>
              </div>
              <label className="announcement-schedule-label" htmlFor="announcement-scheduled-at">
                Publication date and time
              </label>
              <input
                id="announcement-scheduled-at"
                type="datetime-local"
                value={form.scheduledAt}
                min={getMalaysiaDateTimeInput()}
                onChange={(event) => change('scheduledAt', event.target.value)}
                required={showSchedule}
              />
              <span className="announcement-help">
                All times use Malaysia Time (MYT, UTC+8).
              </span>
            </div>
          )}

          {actionError && (
            <div className="announcement-message announcement-message--error" role="alert">
              {actionError}
            </div>
          )}
        </div>

        <div className="announcement-form__footer">
          <button
            type="button"
            className="announcement-button announcement-button--secondary"
            onClick={requestClose}
            disabled={saving}
          >
            Cancel
          </button>

          {isEditingPublished ? (
            <button
              type="button"
              className="announcement-button announcement-button--primary"
              onClick={() => submit('update')}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="announcement-button announcement-button--secondary"
                onClick={() => submit('draft')}
                disabled={saving}
              >
                {saving && actionMode === 'draft' ? 'Saving...' : 'Save as Draft'}
              </button>
              <button
                type="button"
                className="announcement-button announcement-button--primary"
                onClick={() => submit('publish')}
                disabled={saving}
              >
                {saving && actionMode === 'publish' ? 'Publishing...' : 'Publish Now'}
              </button>
              <button
                type="button"
                className="announcement-button announcement-button--schedule"
                onClick={() => {
                  if (!showSchedule) {
                    setShowSchedule(true);
                    return;
                  }
                  submit('schedule');
                }}
                disabled={saving}
              >
                {saving && actionMode === 'schedule'
                  ? 'Scheduling...'
                  : showSchedule
                    ? 'Confirm Schedule'
                    : 'Schedule Post'}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}

export default function AnnouncementsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [successDialog, setSuccessDialog] = useState(null);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(null);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const rows = await getAnnouncements();
      setItems(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(err.message || 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    getAnnouncements()
      .then((rows) => {
        if (isMounted) setItems(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (isMounted) setError(err.message || 'Unable to load announcements.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const publishedCount = items.filter((item) => getStatus(item) === 'published').length;
  const scheduledCount = items.filter((item) => getStatus(item) === 'scheduled').length;
  const draftCount = items.filter((item) => getStatus(item) === 'draft').length;

  const filteredItems = items.filter((item) => (
    filter === 'all' || getStatus(item) === filter
  ));

  async function handleSave(values, mode) {
    setSaving(true);
    setError('');
    setNotice('');

    let id = form.id;
    let createdDuringSave = false;

    try {
      if (id) {
        await updateAnnouncement(id, values);
      } else {
        const created = await createAnnouncement(values);
        id = created?.id;
        if (!id) throw new Error('The announcement was created but its ID was not returned.');
        createdDuringSave = true;
      }

      if (mode === 'publish') {
        const result = await publishAnnouncement(id);
        setSuccessDialog({
          title: values.title,
          category: values.category,
          notifiedCount: result?.notifiedCount ?? 0,
        });
      } else if (mode === 'schedule') {
        const scheduledAt = malaysiaInputToIso(values.scheduledAt);
        await scheduleAnnouncement(id, scheduledAt);
        setNotice(`Announcement scheduled for ${formatDate(scheduledAt)} Malaysia time.`);
      } else if (mode === 'draft') {
        if (values.hasExistingSchedule) {
          await cancelScheduleAnnouncement(id);
        }
        setNotice(form.id ? 'Announcement changes saved.' : 'Announcement saved as a draft.');
      } else {
        setNotice('Announcement changes saved.');
      }

      setForm(null);
      await loadAnnouncements();
    } catch (err) {
      // If creation succeeded but publishing/scheduling failed, keep the new
      // record ID and entered values so retrying updates the same record.
      if (createdDuringSave && id) {
        setForm({
          id,
          title: values.title,
          message: values.message,
          category: values.category,
          scheduledAt: values.scheduledAt,
          is_published: false,
        });
      }
      setError(err.message || 'Could not save announcement.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish(item) {
    if (!window.confirm(`Publish "${item.title}" and notify all student demo accounts now?`)) return;

    setError('');
    setNotice('');

    try {
      const result = await publishAnnouncement(item.id);
      setSuccessDialog({
        title: item.title,
        category: item.category,
        notifiedCount: result?.notifiedCount ?? 0,
      });
      await loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Could not publish announcement.');
    }
  }

  async function handleCancelSchedule(item) {
    if (!window.confirm(`Cancel the scheduled publication of "${item.title}" and return it to drafts?`)) return;

    setError('');
    setNotice('');

    try {
      await cancelScheduleAnnouncement(item.id);
      setNotice('Schedule cancelled. The announcement is now a draft.');
      await loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Could not cancel the schedule.');
    }
  }

  async function handleUnpublish(item) {
    if (!window.confirm(`Move "${item.title}" back to drafts? Existing mobile notifications will not be recalled.`)) return;

    setError('');
    setNotice('');

    try {
      await unpublishAnnouncement(item.id);
      setNotice('Announcement moved back to drafts.');
      await loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Could not unpublish announcement.');
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.title}"? Existing student notifications will remain in their notification history.`)) return;

    setError('');
    setNotice('');

    try {
      await deleteAnnouncement(item.id);
      setNotice('Announcement deleted.');
      await loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Could not delete announcement.');
    }
  }

  function openEditForm(item) {
    setForm({
      id: item.id,
      title: item.title,
      message: item.message,
      category: item.category || 'general',
      scheduled_at: item.scheduled_at,
      is_published: item.is_published,
    });
  }

  return (
    <section className="announcements-page">
      <header className="announcements-header">
        <div>
          <span className="announcement-eyebrow">📣 OSEM MANAGEMENT</span>
          <h1>Announcements Management</h1>
          <p>Create, publish and schedule campus announcements for SecureU students.</p>
        </div>

        <button
          type="button"
          className="announcement-button announcement-button--primary"
          onClick={() => setForm({ ...EMPTY_FORM })}
        >
          <span aria-hidden="true">＋</span>
          Create announcement
        </button>
      </header>

      <div className="announcement-stats">
        <article className="announcement-stat">
          <span className="announcement-stat__icon">▤</span>
          <div>
            <strong>{items.length}</strong>
            <span>Total announcements</span>
          </div>
        </article>

        <article className="announcement-stat announcement-stat--published">
          <span className="announcement-stat__icon">✓</span>
          <div>
            <strong>{publishedCount}</strong>
            <span>Published</span>
          </div>
        </article>

        <article className="announcement-stat announcement-stat--scheduled">
          <span className="announcement-stat__icon">◷</span>
          <div>
            <strong>{scheduledCount}</strong>
            <span>Scheduled</span>
          </div>
        </article>

        <article className="announcement-stat announcement-stat--draft">
          <span className="announcement-stat__icon">✎</span>
          <div>
            <strong>{draftCount}</strong>
            <span>Drafts</span>
          </div>
        </article>
      </div>

      {notice && (
        <div className="announcement-message announcement-message--success" role="status">
          {notice}
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss">×</button>
        </div>
      )}

      {error && (
        <div className="announcement-message announcement-message--error" role="alert">
          {error}
          <button type="button" onClick={() => setError('')} aria-label="Dismiss">×</button>
        </div>
      )}

      <div className="announcement-list-panel">
        <div className="announcement-list-heading">
          <div>
            <h2>All announcements</h2>
            <p>Manage campus notices and publication status.</p>
          </div>

          <button
            type="button"
            className="announcement-button announcement-button--secondary"
            onClick={loadAnnouncements}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </div>

        <div className="announcement-filters" role="group" aria-label="Filter announcements">
          {[
            ['all', 'All', items.length],
            ['published', 'Published', publishedCount],
            ['scheduled', 'Scheduled', scheduledCount],
            ['draft', 'Drafts', draftCount],
          ].map(([value, label, count]) => (
            <button
              type="button"
              key={value}
              className={`announcement-filter ${filter === value ? 'is-active' : ''}`}
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
            >
              {label}
              <span>{count}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="announcement-state">Loading announcements...</div>
        ) : filteredItems.length === 0 ? (
          <div className="announcement-state">
            <span className="announcement-empty-icon">📣</span>
            <strong>No announcements found</strong>
            <p>
              {filter === 'scheduled'
                ? 'There are no scheduled announcements yet.'
                : 'Create an announcement to share information with students.'}
            </p>
          </div>
        ) : (
          <div className="announcement-list">
            {filteredItems.map((item) => {
              const status = getStatus(item);

              return (
                <article className="announcement-card" key={item.id}>
                  <div className="announcement-card__top">
                    <div className="announcement-card__title">
                      <span className="announcement-category">{item.category || 'general'}</span>
                      <h3>{item.title}</h3>
                    </div>

                    <span className={`announcement-status is-${status}`}>
                      {status === 'published' ? 'Published' : status === 'scheduled' ? 'Scheduled' : 'Draft'}
                    </span>
                  </div>

                  <p className="announcement-card__message">{item.message}</p>

                  <div className="announcement-card__meta">
                    <span>Created: {formatDate(item.created_at)}</span>
                    {status === 'published' && <span>Published: {formatDate(item.published_at)}</span>}
                    {status === 'scheduled' && <span>Scheduled: {formatDate(item.scheduled_at)} MYT</span>}
                  </div>

                  <div className="announcement-card__actions">
                    <button
                      type="button"
                      className="announcement-button announcement-button--secondary"
                      onClick={() => openEditForm(item)}
                    >
                      {status === 'scheduled' ? 'Edit schedule' : 'Edit'}
                    </button>

                    {status === 'scheduled' && (
                      <button
                        type="button"
                        className="announcement-button announcement-button--secondary"
                        onClick={() => handleCancelSchedule(item)}
                      >
                        Cancel Schedule
                      </button>
                    )}

                    {status === 'draft' && (
                      <button
                        type="button"
                        className="announcement-button announcement-button--primary"
                        onClick={() => handlePublish(item)}
                      >
                        Publish & notify
                      </button>
                    )}

                    {status === 'published' && (
                      <button
                        type="button"
                        className="announcement-button announcement-button--secondary"
                        onClick={() => handleUnpublish(item)}
                      >
                        Unpublish
                      </button>
                    )}

                    <button
                      type="button"
                      className="announcement-button announcement-button--delete"
                      onClick={() => handleDelete(item)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {form && (
        <AnnouncementForm
          key={form.id || 'new-announcement'}
          initial={form}
          saving={saving}
          onClose={() => !saving && setForm(null)}
          onSave={handleSave}
        />
      )}

      {successDialog && (
        <AnnouncementSuccessModal
          announcement={successDialog}
          onClose={() => setSuccessDialog(null)}
        />
      )}
    </section>
  );
}
