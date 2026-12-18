import { useEffect, useRef, useState } from 'react';

const day = (d) => new Date(`${d}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const H = 280;          // chart height in px
const LEFT = 45;        // room for the y-axis numbers
const RIGHT = 15;
const MIN_W = 520;      // below this the chart scrolls sideways instead of squashing
const TIP_W = 170;      // tooltip width in px

export default function ForecastChart({ history, forecast }) {
  const [hover, setHover] = useState(null);

  // Measure the card so the SVG is drawn at its real size (1 unit = 1 px).
  // That keeps all text at the same size as the rest of the page.
  const wrapRef = useRef(null);
  const [W, setW] = useState(700);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(MIN_W, Math.floor(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const all = [...history, ...forecast];
  const max = Math.ceil(Math.max(4, ...all.map((p) => p.upper ?? p.value)) / 4) * 4;
  const plotW = W - LEFT - RIGHT;
  const x = (i) => LEFT + (i * plotW) / (all.length - 1);
  const y = (v) => 250 - (v / max) * 225;
  const start = history.length - 1;
  const future = [history[start], ...forecast];
  const line = (pts, offset, k = 'value') => pts.map((p, i) => `${x(i + offset)},${y(p[k] ?? p.value)}`).join(' ');
  const band = `${line(future, start, 'upper')} ${future.map((p, i) => `${x(i + start)},${y(p.lower ?? p.value)}`).reverse().join(' ')}`;

  // About one date label per 70px, so labels never overlap at any width
  const every = Math.ceil(all.length / Math.max(2, Math.floor(plotW / 70)));

  // Hover details. "hover" is the index of the point under the pointer.
  const point = hover == null ? null : all[hover];
  const isFuture = hover > start;
  const boxX = point ? Math.min(Math.max(x(hover) - TIP_W / 2, LEFT), W - RIGHT - TIP_W) : 0;
  const boxHeight = isFuture ? 66 : 48;
  const boxY = point ? Math.max(y(point.value) - boxHeight - 12, 4) : 0;
  const step = plotW / (all.length - 1);

  return (
    <>
      <div className="chart" ref={wrapRef}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Actual and forecast daily incidents">
          {[0, 1, 2, 3, 4].map((t) => (
            <g key={t}>
              <line className="chart__grid" x1={LEFT} x2={W - RIGHT} y1={y((max * t) / 4)} y2={y((max * t) / 4)} />
              <text x={LEFT - 10} y={y((max * t) / 4) + 4} textAnchor="end">{(max * t) / 4}</text>
            </g>
          ))}
          <polygon className="chart__band" points={band} />
          <line className="chart__start" x1={x(start)} x2={x(start)} y1="20" y2="250" />
          <text x={x(start) + 6} y="14">Forecast start</text>
          <polyline className="chart__actual" points={line(history, 0)} />
          <polyline className="chart__forecast" points={line(future, start)} />
          {all.map((p, i) => (
            <g key={p.date}>
              <circle className={i > start ? 'chart__dot--forecast' : 'chart__dot'} cx={x(i)} cy={y(p.value)} r="3.5" />
              {i % every === 0 && <text x={x(i)} y="272" textAnchor="middle">{day(p.date)}</text>}
            </g>
          ))}
          {all.map((p, i) => (
            <rect key={p.date} className="chart__hit" x={x(i) - step / 2} y="20" width={step} height="230"
              tabIndex={0} aria-label={`${day(p.date)}: ${p.value} incidents`}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          ))}
          {point && (
            <g className="chart__tip">
              <line x1={x(hover)} x2={x(hover)} y1="20" y2="250" />
              <circle cx={x(hover)} cy={y(point.value)} r="6" />
              <rect x={boxX} y={boxY} width={TIP_W} height={boxHeight} rx="8" />
              <text x={boxX + 12} y={boxY + 19}>{day(point.date)} · {isFuture ? 'Forecast' : 'Actual'}</text>
              <text className="chart__tip-value" x={boxX + 12} y={boxY + 40}>{point.value} incidents</text>
              {isFuture && <text x={boxX + 12} y={boxY + 58}>Likely range: {point.lower} to {point.upper}</text>}
            </g>
          )}
        </svg>
      </div>
      <p className="chart__legend">
        <span className="key key--actual">Actual incidents</span>
        <span className="key key--forecast">Forecast (ARIMA)</span>
        <span className="key key--band">95% confidence interval</span>
      </p>
    </>
  );
}