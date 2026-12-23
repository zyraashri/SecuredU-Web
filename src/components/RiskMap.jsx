import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { HeatLayer } from 'leaflet.heat';
import 'leaflet/dist/leaflet.css';

const FALLBACK_CENTER = [3.2515, 101.734];
const GRADIENT = { 0.15: '#7dd663', 0.4: '#f7ce4a', 0.7: '#ef9138', 1: '#d0362c' };
const LEVEL_COLOR = { High: '#d0362c', Medium: '#e4a52f', Low: '#269b72' };
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const hasCoords = (zone) => Number.isFinite(zone.lat) && Number.isFinite(zone.lng);

export default function RiskMap({ heat = [], zones = [], children }) {
  const el = useRef(null);
  const weights = heat.map((point) => point[2]);
  const lo = weights.length ? Math.min(...weights) : 0;
  const hi = weights.length ? Math.max(...weights) : 0;
  const hasMapData = heat.length > 0 || zones.some(hasCoords);

  useEffect(() => {
    if (!el.current) return undefined;
    const validZones = zones.filter(hasCoords);

    const map = L.map(el.current, {
      scrollWheelZoom: false,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.tileLayer(TILES, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const spots = heat.length
      ? heat.map((point) => [point[0], point[1]])
      : validZones.map((zone) => [zone.lat, zone.lng]);

    if (spots.length) {
      map.fitBounds(L.latLngBounds(spots), { padding: [48, 48], maxZoom: 17 });
    } else {
      map.setView(FALLBACK_CENTER, 16);
    }

    if (heat.length) {
      new HeatLayer(heat, {
        radius: 18,
        blur: 14,
        minOpacity: 0.35,
        max: Math.max(1, hi * 1.2),
        maxZoom: map.getZoom(),
        gradient: GRADIENT,
      }).addTo(map);
    }

    validZones.forEach((zone, index) => {
      L.circleMarker([zone.lat, zone.lng], {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: LEVEL_COLOR[zone.level] ?? LEVEL_COLOR.Low,
        fillOpacity: 0.95,
      })
        .bindTooltip(zone.name, {
          permanent: index < 5,
          direction: 'right',
          offset: [10, 0],
          className: 'pp-maplabel',
        })
        .addTo(map);
    });

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el.current);

    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [heat, zones, hi]);

  return (
    <div className="pp-map">
      <div
        ref={el}
        className="pp-map__canvas"
        role="img"
        aria-label="Area-level incident concentration map of IIUM Gombak campus"
      />
      {children}
      {!hasMapData && (
        <p className="pp-map__empty" role="status">
          No aggregated campus-area data is available yet.
        </p>
      )}
      {heat.length > 0 && (
        <div
          className="pp-map__legend"
          title="Aggregated incident density; individual incident coordinates are not shown"
        >
          <div
            className="pp-map__bar"
            style={{ background: `linear-gradient(90deg, ${Object.values(GRADIENT).join(', ')})` }}
          />
          <div className="pp-map__scale">
            <span>{lo}</span><span>Risk density</span><span>{hi}</span>
          </div>
        </div>
      )}
    </div>
  );
}
