import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { HeatLayer } from 'leaflet.heat';
import 'leaflet/dist/leaflet.css';

const FALLBACK_CENTER = [3.2515, 101.734];
const GRADIENT = { 0.15: '#7dd663', 0.4: '#f7ce4a', 0.7: '#ef9138', 1: '#d0362c' };
const LEVEL_COLOR = { High: '#d0362c', Medium: '#f7ce4a', Low: '#7dd663' };
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const hasCoords = (z) => Number.isFinite(z.lat) && Number.isFinite(z.lng);

export default function RiskMap({ heat = [], zones = [], children }) {
  const el = useRef(null);
  const weights = heat.map((p) => p[2]);
  const lo = weights.length ? Math.min(...weights) : 0;
  const hi = weights.length ? Math.max(...weights) : 0;

  useEffect(() => {
    const map = L.map(el.current, { scrollWheelZoom: false, zoomControl: false, attributionControl: true });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.tileLayer(TILES, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const spots = heat.length ? heat.map((p) => [p[0], p[1]]) : zones.filter(hasCoords).map((z) => [z.lat, z.lng]);
    if (spots.length) map.fitBounds(L.latLngBounds(spots), { padding: [60, 60], maxZoom: 18 });
    else map.setView(FALLBACK_CENTER, 16);

    if (heat.length) {
      new HeatLayer(heat, {
        radius: 18,
        blur: 14,
        minOpacity: 0.35,
        max: Math.max(1, hi * 1.2),
        maxZoom: map.getZoom(), // full strength at the opening zoom
        gradient: GRADIENT,
      }).addTo(map);
    }

    // One dot per zone, coloured by risk level. The top 5 zones keep a name label; the rest show it on hover.
    zones.filter(hasCoords).forEach((z, i) => {
      L.circleMarker([z.lat, z.lng], {
        radius: 7,
        color: '#fff',
        weight: 2,
        fillColor: LEVEL_COLOR[z.level] ?? LEVEL_COLOR.Low,
        fillOpacity: 1,
      })
        .bindTooltip(z.name, { permanent: i < 5, direction: 'right', offset: [10, 0], className: 'pp-maplabel' })
        .addTo(map);
    });

    // Leaflet measures its box on creation; re-measure if the card resizes.
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      map.remove();
    };
  }, [heat, zones, hi]);

  const empty = !heat.length;

  return (
    <div className="pp-map">
      <div ref={el} className="pp-map__canvas" role="img" aria-label="Map of predicted risk density across campus" />
      {children}
      {empty && (
        <p className="pp-map__empty" role="status">
          No incident locations to draw yet. Add latitude and longitude to the incidents, then run predict.py again.
        </p>
      )}
      {!empty && (
        <div className="pp-map__legend" title="Number of incidents in each map cell (about 11 m wide) over the last 90 days">
          <div className="pp-map__bar" style={{ background: `linear-gradient(90deg, ${Object.values(GRADIENT).join(', ')})` }} />
          <div className="pp-map__scale"><span>{lo}</span><span>Risk Density</span><span>{hi}</span></div>
        </div>
      )}
    </div>
  );
}