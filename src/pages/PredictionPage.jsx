import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import ForecastChart from '../components/ForecastChart.jsx';
import RiskMap from '../components/RiskMap.jsx';
import { getPrediction } from '../services/predictions.js';
import '../styles/prediction.css';
import { DEMO } from '../services/supabase.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SLOTS = ['12 AM - 4 AM', '4 AM - 8 AM', '8 AM - 12 PM', '12 PM - 4 PM', '4 PM - 8 PM', '8 PM - 12 AM'];
const LEVEL_LABEL = ['Very low', 'Low', 'Moderate', 'Elevated', 'High', 'Very high'];

function Panel({ title, subtitle, className = '', children }) {
  return (
    <section className={`pp-card ${className}`}>
      <header className="pp-card__head">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function StatCard({ icon, label, value, delta, deltaLabel, tone = 'blue' }) {
  return (
    <div className="pp-stat">
      <span className={`pp-stat__icon pp-stat__icon--${tone}`}>
        <Icon name={icon} size={22} />
      </span>
      <div>
        <p className="pp-stat__label">{label}</p>
        <p className="pp-stat__value">{value}</p>
        {delta != null && (
          <p className={`pp-stat__delta ${delta > 0 ? 'pp-bad' : 'pp-good'}`}>
            {delta > 0 ? '↑' : delta < 0 ? '↓' : ''} {Math.abs(delta)}% <span>{deltaLabel}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function HeatGrid({ levels }) {
  return (
    <>
      <div className="pp-table-wrap">
        <table className="pp-heat">
          <thead>
            <tr>
              <th />
              {DAYS.map((d) => (
                <th key={d}>{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SLOTS.map((slot, r) => (
              <tr key={slot}>
                <th>{slot}</th>
                {levels[r].map((lv, c) => (
                  <td key={DAYS[c]} className={`pp-lvl${lv}`} title={`${DAYS[c]}, ${slot}: ${LEVEL_LABEL[lv]} risk`}>
                    <span className="pp-sr">{LEVEL_LABEL[lv]}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pp-scale">
        <span>Low</span>
        <span className="pp-scale__bar" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <i key={n} className={`pp-lvl${n}`} />
          ))}
        </span>
        <span>High</span>
      </p>
    </>
  );
}

export default function PredictionPage() {
  const [range, setRange] = useState(7);
  const [result, setResult] = useState({});

  useEffect(() => {
    let active = true;
    getPrediction(range)
      .then((data) => active && setResult({ range, data }))
      .catch((e) => active && setResult({ range, error: e.message }));
    return () => {
      active = false;
    };
  }, [range]);

  const loading = result.range !== range;
  const data = loading ? null : result.data;
  const error = loading ? null : result.error;
  const s = data?.summary;
  const top = data?.zones?.[0];

  return (
    <div className="pp">
      <header className="pp-header">
        <div>
          <h1>Prediction Dashboard</h1>
          <p>{DEMO ? 'Sample data, for design preview only.' : 'Use the forecast to plan patrols.'}</p>
        </div>
        <div className="pp-range">
          <span>Updated {data ? new Date(data.generatedAt).toLocaleString('en-GB') : '…'}</span>
          <div className="pp-seg" role="group" aria-label="Forecast range">
            {[7, 30].map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                {r} days
              </button>
            ))}
          </div>
        </div>
      </header>

      {loading && <p className="pp-state" role="status">Loading forecast…</p>}
      {error && <p className="pp-state pp-state--error" role="alert">{error}</p>}

          {data && (
        <>
          <div className="pp-grid pp-grid--3">
            <StatCard
              icon="bar"
              label={`Predicted Incidents (next ${range} days)`}
              value={s.total}
              delta={s.change}
              deltaLabel={`vs previous ${range} days`}
            />
            <StatCard
              icon="list"
              tone="orange"
              label="Average per Day"
              value={s.average}
              delta={s.averageChange ?? s.change}
              deltaLabel={`vs previous ${range} days`}
            />
            <StatCard icon="alert" tone="red" label="Peak Risk Time" value={s.peak} />
          </div>

          <Panel className="pp-section" title="Summary" subtitle={`What to expect in the next ${range} days`}>
            <ul className="pp-insights">
              <li>
                <Icon name="bar" size={20} />
                <p>
                  {s.change != null ? (
                    <>
                      Incidents are expected to {s.change >= 0 ? 'increase' : 'decrease'} by{' '}
                      <strong>{Math.abs(s.change)}%</strong> over the next {range} days.
                    </>
                  ) : (
                    <>
                      About <strong>{s.total}</strong> incidents are expected over the next {range} days.
                    </>
                  )}
                </p>
              </li>
              <li>
                <Icon name="clock" size={20} />
                <p>
                  Highest risk is <strong>{s.peak}</strong> on weekdays.
                </p>
              </li>
              {top && (
                <li>
                  <Icon name="pin" size={20} />
                  <p>
                    <strong>{top.name}</strong> has the most recent incidents.
                  </p>
                </li>
              )}
              <li className="pp-insights__action">
                <Icon name="shield" size={20} />
                <p>
                  Increase patrols{top ? ` around ${top.name}` : ''} during {s.peak}.
                </p>
              </li>
            </ul>
          </Panel>

          <Panel className="pp-section" title="Predicted Incident Trend" subtitle="Actual vs forecast incidents per day">
            <ForecastChart history={data.history} forecast={data.forecast} />
          </Panel>

          <div className="pp-grid pp-grid--2 pp-section">
            <Panel className="pp-card--center" title="High-Risk Times" subtitle="Predicted risk by time of day, from the last 90 days">
              <HeatGrid levels={data.timeRisk} />
            </Panel>

            <Panel title="High-Risk Zone Prediction" subtitle="Predicted risk level across campus areas">
              <RiskMap heat={data.heat ?? []} zones={data.zones ?? []}>
                {data.zones?.length > 0 && (
                  <ul className="pp-zones pp-map__zones">
                    {data.zones.map((z) => {
                      const lv = { Low: 1, Medium: 2, High: 4 }[z.level];
                      return (
                        <li key={z.name}>
                          <div>
                            <strong>{z.name}</strong>
                            {lv != null && (
                              <span>
                                <i className={`pp-swatch pp-lvl${lv}`} aria-hidden="true" /> {z.level} Risk
                              </span>
                            )}
                          </div>
                          {z.change != null && (
                            <span className={`pp-zones__change ${z.change > 0 ? 'pp-bad' : z.change < 0 ? 'pp-good' : ''}`}>
                              {z.change >= 0 ? '+' : '-'}{Math.abs(z.change)}% {z.change > 0 ? '↑' : z.change < 0 ? '↓' : ''}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </RiskMap>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}