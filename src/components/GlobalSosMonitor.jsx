import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { getSosAlerts, updateSosStatus } from '../services/sosAlerts.js';
import '../styles/sos.css';

function formatDate(value) {
  if (!value) return 'Time unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';
  return date.toLocaleString('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function displayReference(alert) {
  return alert.reference_code || `SOS-${new Date(alert.timestamp).getFullYear()}-${String(alert.sosID || '').slice(-6).toUpperCase()}`;
}

function playEmergencyTone() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, context.currentTime);
    oscillator.frequency.setValueAtTime(660, context.currentTime + 0.22);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.48);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.5);
    oscillator.onended = () => { void context.close(); };
  } catch {
    // Browser audio can be blocked until an operator enables it.
  }
}

function EmergencyAlertModal({ alert, busy, onDismiss, onViewDetails, onAcknowledge }) {
  if (!alert) return null;

  const mapsUrl = alert.latitude != null && alert.longitude != null
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${alert.latitude},${alert.longitude}`)}`
    : null;

  return createPortal(
    <div className="sos-emergency-backdrop" role="presentation">
      <section className="sos-emergency" role="alertdialog" aria-modal="true" aria-labelledby="global-sos-title">
        <header className="sos-emergency__header">
          <div className="sos-emergency__symbol"><Icon name="alert" size={27} /></div>
          <div className="sos-emergency__heading">
            <span>Priority emergency notification</span>
            <h2 id="global-sos-title">New SOS alert detected</h2>
            <p>A student has triggered an emergency alert. Immediate response may be required.</p>
          </div>
          <button className="sos-emergency__close" type="button" onClick={onDismiss} aria-label="Dismiss notification">
            <Icon name="close" size={19} />
          </button>
        </header>
        <div className="sos-emergency__body">
          <div className="sos-emergency__student">
            <span className="sos-emergency__avatar"><Icon name="alert" size={23} /></span>
            <div>
              <strong>{alert.student?.full_name || 'Student profile unavailable'}</strong>
              <span>{displayReference(alert)}</span>
            </div>
            <span className="sos-status sos-status--active"><span className="sos-status__dot" />Active</span>
          </div>
          <div className="sos-emergency__facts">
            <div><span>Phone number</span><strong>{alert.student?.phone || 'Not provided'}</strong></div>
            <div><span>Alert received</span><strong>{formatDate(alert.timestamp)}</strong></div>
            <div><span>Location</span><strong>{alert.gpsLocation || 'GPS location received'}</strong></div>
            <div><span>GPS accuracy</span><strong>{alert.accuracy_m != null ? `±${Number(alert.accuracy_m).toFixed(0)} metres` : 'Not provided'}</strong></div>
          </div>
          <div className="sos-emergency__coordinates">
            <div><Icon name="pin" size={19} /><span>{alert.latitude != null && alert.longitude != null ? `${alert.latitude}, ${alert.longitude}` : 'Coordinates unavailable'}</span></div>
            {mapsUrl && <a className="sos-location-link" href={mapsUrl} target="_blank" rel="noreferrer"><Icon name="pin" size={15} /> Open in Google Maps <Icon name="external" size={13} /></a>}
          </div>
          <div className="sos-emergency__actions">
            <button className="sos-button sos-button--danger" type="button" disabled={busy} onClick={() => onAcknowledge(alert)}>
              {busy ? 'Updating…' : 'Acknowledge alert'}
            </button>
            <button className="sos-button sos-button--secondary" type="button" onClick={() => onViewDetails(alert)}>View SOS management</button>
          </div>
          <p className="sos-emergency__hint">Dismissing this notification does not cancel or resolve the SOS alert.</p>
        </div>
      </section>
    </div>,
    document.body
  );
}

export default function GlobalSosMonitor() {
  const navigate = useNavigate();
  const [queue, setQueue] = useState([]);
  const [busy, setBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [cancelledAlert, setCancelledAlert] = useState(null);
  const seenIds = useRef(new Set());
  const previousStatuses = useRef(new Map());
  const hasInitialSnapshot = useRef(false);

  useEffect(() => {
    let mounted = true;
    let inFlight = false;

    async function pollAlerts() {
      if (inFlight) return;
      inFlight = true;

      try {
        const rows = await getSosAlerts();
        if (!mounted) return;

        const activeIds = new Set(rows.filter((row) => row.status === 'active').map((row) => row.sosID));

        if (hasInitialSnapshot.current) {
          const incoming = rows.filter((row) => row.status === 'active' && !seenIds.current.has(row.sosID));
          if (incoming.length) {
            setQueue((current) => {
              const queuedIds = new Set(current.map((row) => row.sosID));
              return [...current, ...incoming.filter((row) => !queuedIds.has(row.sosID))];
            });

            if (soundEnabled) playEmergencyTone();
            if ('Notification' in window && Notification.permission === 'granted') {
              incoming.forEach((row) => {
                new Notification('New SecureU SOS alert', {
                  body: `${row.student?.full_name || 'A student'} · ${row.gpsLocation || 'Location received'}`,
                  tag: row.sosID,
                });
              });
            }
          }

          const newlyCancelled = rows.find((row) => (
            previousStatuses.current.get(row.sosID) === 'active' && row.status === 'cancelled'
          ));
          if (newlyCancelled) {
            setCancelledAlert(newlyCancelled);
            window.setTimeout(() => {
              if (mounted) setCancelledAlert((current) => current?.sosID === newlyCancelled.sosID ? null : current);
            }, 7000);
          }

          setQueue((current) => current.filter((row) => activeIds.has(row.sosID)));
        }

        rows.forEach((row) => {
          seenIds.current.add(row.sosID);
          previousStatuses.current.set(row.sosID, row.status);
        });
        hasInitialSnapshot.current = true;
      } catch (error) {
        // The SOS management page shows detailed connection errors. Keep the
        // global listener alive and retry on the next poll.
        console.error('Global SOS monitoring refresh failed:', error);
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
  }, [soundEnabled]);

  async function acknowledge(alert) {
    if (!window.confirm('Acknowledge this incoming SOS alert?')) return;
    setBusy(true);
    try {
      await updateSosStatus(alert.sosID, 'acknowledged', 'active');
      setQueue((current) => current.filter((row) => row.sosID !== alert.sosID));
    } catch (error) {
      window.alert(error.message || 'Unable to acknowledge this SOS alert.');
    } finally {
      setBusy(false);
    }
  }

  async function enableSound() {
    if ('Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Browser notification permission is optional.
      }
    }
    setSoundEnabled(true);
    playEmergencyTone();
  }

  const currentAlert = queue[0] || null;

  return (
    <>
      <button
        className="sos-button sos-button--secondary"
        type="button"
        onClick={enableSound}
        aria-pressed={soundEnabled}
        title="Enable SOS sound and browser notifications"
        style={{ marginLeft: 'auto', marginRight: '18px', whiteSpace: 'nowrap' }}
      >
        <Icon name="alert" size={15} /> {soundEnabled ? 'SOS sound enabled' : 'Enable SOS sound'}
      </button>
      <EmergencyAlertModal
        alert={currentAlert}
        busy={busy}
        onDismiss={() => setQueue((current) => current.slice(1))}
        onAcknowledge={acknowledge}
        onViewDetails={() => {
          setQueue((current) => current.slice(1));
          navigate('/sos-alerts');
        }}
      />
      {cancelledAlert && (
        <div
          role="status"
          className="sos-message sos-message--success"
          style={{ position: 'fixed', top: '82px', right: '20px', zIndex: 1200, maxWidth: '420px', boxShadow: '0 8px 28px rgba(15, 23, 42, .16)' }}
        >
          <div>
            <strong>Student cancelled an SOS alert</strong>
            <p>{displayReference(cancelledAlert)} · {cancelledAlert.student?.full_name || 'Student'}</p>
          </div>
          <button type="button" className="sos-icon-button" onClick={() => setCancelledAlert(null)} aria-label="Dismiss cancellation notice">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </>
  );
}
