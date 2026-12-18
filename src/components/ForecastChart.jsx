import { useState } from 'react';

const day = (d) => new Date(`${d}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export default function ForecastChart({ history, forecast }) {
  const [hover, setHover] = useState(null);
  const all = [...history, ...forecast];
  const max = Math.ceil(Math.max(4, ...all.map((p) => p.upper ?? p.value)) / 4) * 4;
  const x = (i) => 45 + (i * 640) / (all.length - 1);
  const y = (v) => 250 - (v / max) * 225;
  const start = history.length - 1;
  const future = [history[start], ...forecast];
  const line = (pts, offset, k = 'value') => pts.map((p, i) => `${x(i + offset)},${y(p[k] ?? p.value)}`).join(' ');
  const band = `${line(future, start, 'upper')} ${future.map((p, i) => `${x(i + start)},${y(p.lower ?? p.value)}`).reverse().join(' ')}`;
  const every = Math.ceil(all.length / 9);

  // Hover details. "hover" is the index of the point under the pointer.
  const point = hover == null ? null : all[hover];
  const isFuture = hover > start;
  const boxX = point ? Math.min(Math.max(x(hover) - 80, 45), 525) : 0;
  const boxHeight = isFuture ? 62 : 46;
  const boxY = point ? Math.max(y(point.value) - boxHeight - 12, 4) : 0;
  const step = (x(all.length - 1) - x(0)) / (all.length - 1);

  return (
    <>
      <div className="chart">
        <svg viewBox="0 0 700 280" role="img" aria-label="Actual and forecast daily incidents">
          {[0, 1, 2, 3, 4].map((t) => (
            <g key={t}>
              <line className="chart__grid" x1="45" x2="685" y1={y((max * t) / 4)} y2={y((max * t) / 4)} />
              <text x="35" y={y((max * t) / 4) + 4} textAnchor="end">{(max * t) / 4}</text>
            </g>
          ))}
          <polygon className="chart__band" points={band} />
          <line className="chart__start" x1={x(start)} x2={x(start)} y1="15" y2="250" />
          <text x={x(start) + 6} y="14">Forecast start</text>
          <polyline className="chart__actual" points={line(history, 0)} />
          <polyline className="chart__forecast" points={line(future, start)} />
          {all.map((p, i) => (
            <g key={p.date}>
              <circle className={i > start ? 'chart__dot--forecast' : 'chart__dot'} cx={x(i)} cy={y(p.value)} r="3.5" />
              {i % every === 0 && <text x={x(i)} y="270" textAnchor="middle">{day(p.date)}</text>}
            </g>
          ))}
          {all.map((p, i) => (
            <rect key={p.date} className="chart__hit" x={x(i) - step / 2} y="15" width={step} height="235"
              tabIndex={0} aria-label={`${day(p.date)}: ${p.value} incidents`}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          ))}
          {point && (
            <g className="chart__tip">
              <line x1={x(hover)} x2={x(hover)} y1="15" y2="250" />
              <circle cx={x(hover)} cy={y(point.value)} r="6" />
              <rect x={boxX} y={boxY} width="160" height={boxHeight} rx="8" />
              <text x={boxX + 10} y={boxY + 18}>{day(point.date)} · {isFuture ? 'Forecast' : 'Actual'}</text>
              <text className="chart__tip-value" x={boxX + 10} y={boxY + 36}>{point.value} incidents</text>
              {isFuture && <text x={boxX + 10} y={boxY + 53}>Likely range: {point.lower} to {point.upper}</text>}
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