import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/sos-map.css';

const CAMPUS_CENTER = [3.2505, 101.735];

function hasCoordinates(alert) {
  return alert.latitude != null
    && alert.longitude != null
    && Number.isFinite(Number(alert.latitude))
    && Number.isFinite(Number(alert.longitude));
}

function markerIcon(status) {
  const tone = status === 'active' ? 'active' : status === 'acknowledged' ? 'acknowledged' : 'other';
  return L.divIcon({
    className: 'sos-map-marker-shell',
    html: `<span class="sos-map-marker sos-map-marker--${tone}"><span></span></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -13],
  });
}

function FitMapToAlerts({ points }) {
  const map = useMap();

  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(points.map((point) => [point.latitude, point.longitude]), {
        padding: [34, 34],
        maxZoom: 16,
      });
    } else if (points.length === 1) {
      map.setView([points[0].latitude, points[0].longitude], 16);
    }
  }, [map, points]);

  return null;
}

export default function SOSMap({ alerts = [], onSelect, compact = false }) {
  const points = useMemo(
    () => alerts.filter(hasCoordinates).map((alert) => ({
      ...alert,
      latitude: Number(alert.latitude),
      longitude: Number(alert.longitude),
    })),
    [alerts],
  );

  return (
    <div className={`sos-map ${compact ? 'sos-map--compact' : ''}`}>
      <MapContainer
        center={CAMPUS_CENTER}
        zoom={15}
        scrollWheelZoom={!compact}
        className="sos-map__canvas"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitMapToAlerts points={points} />
        {points.map((alert) => (
          <Marker
            key={alert.sosID}
            position={[alert.latitude, alert.longitude]}
            icon={markerIcon(alert.status)}
          >
            <Popup>
              <div className="sos-map-popup">
                <strong>{alert.student?.full_name || 'Student profile unavailable'}</strong>
                <span>{alert.sosID}</span>
                <span className={`sos-map-popup__status sos-map-popup__status--${alert.status}`}>
                  {alert.status?.replace('_', ' ') || 'Unknown'}
                </span>
                <button type="button" onClick={() => onSelect?.(alert)}>View alert details</button>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${alert.latitude},${alert.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Navigate with Google Maps ↗
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="sos-map__legend" aria-label="Map marker legend">
        <span><i className="sos-map-legend-dot sos-map-legend-dot--active" /> Active</span>
        <span><i className="sos-map-legend-dot sos-map-legend-dot--acknowledged" /> Acknowledged</span>
        <span><i className="sos-map-legend-dot sos-map-legend-dot--other" /> Other</span>
      </div>
      {points.length === 0 && (
        <div className="sos-map__empty">No SOS alerts with GPS coordinates are available.</div>
      )}
    </div>
  );
}
