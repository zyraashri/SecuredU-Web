import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { HeatLayer } from 'leaflet.heat';
import 'leaflet/dist/leaflet.css';

// Fallback view (IIUM Gombak) when the data has no coordinates at all.
const FALLBACK_CENTER = [3.2515, 101.734];
const GRADIENT = { 0.15: '#7dd663', 0.4: '#f7ce4a', 0.7: '#ef9138', 1: '#d0362c' };
const TILES = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

const hasCoords = (z) => Number.isFinite(z.lat) && Number.isFinite(z.lng);

/**
 * Campus map with a risk-density heat layer.
 * heat:  [[lat, lng, incidentCount], ...]  (made by ml/predict.py)
 * zones: [{ name, level, change, lat, lng }]
 * children: overlay shown on top of the map (the zone list)
 */
export default function RiskMap({ heat = [], zones = [], children }) {
  const el = useRef(null);
  const weights = heat.map((p) => p[2]);
  const lo = weights.length ? Math.min(...weights) : 0;
  const hi = weights.length ? Math.max(...weights) : 0;

  useEffect(() => {
    const map = L.map(el.current, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
    L.tileLayer(TILES, {
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }).addTo(map);

    // Frame the incidents; if there are none, frame the zone centres; else the fallback.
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

    // Zone name next to each cluster, like the design.
    zones.filter(hasCoords).forEach((z) => {
      L.circleMarker([z.lat, z.lng], { radius: 0, opacity: 0, fillOpacity: 0, interactive: false })
        .bindTooltip(z.name, { permanent: true, direction: 'right', offset: [14, 0], className: 'pp-maplabel' })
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