"""
SecuredU forecast job.

Reads incident reports from Supabase table "incident_reports", fits an ARIMA model to the
daily incident count, and saves 7-day and 30-day forecasts (plus risk heatmap, zone
ranking and map points) to the "predictions" table.

Table columns used: incident_at (timestamptz, stored in UTC), location_code (text).

Usage:
    python src/ml/predict.py --dry-run    # print the summary only
    python src/ml/predict.py              # save to Supabase
"""
import os, sys, json, itertools, warnings
from datetime import datetime, timezone

import pandas as pd
from dotenv import load_dotenv
from statsmodels.tsa.arima.model import ARIMA
from supabase import create_client

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

# ---- Supabase schema (fixed: NOT read from .env, so stale settings cannot break it) ----
TABLE = "incident_reports"
TIME_COL = "incident_at"       # timestamptz (UTC)
ZONE_COL = "location_code"     # text, e.g. mh_hafsah
TZ = "Asia/Kuala_Lumpur"

# Readable name + map coordinates. Matched against the `location` column by code OR by name.
LOCATIONS = {  # code: (name shown on the page, latitude, longitude)
    "aikol": ("AIKOL", 3.2527, 101.7355),
    "celpad": ("CELPAD", 3.2518, 101.7338),
    "kaed": ("KAED", 3.2551, 101.7328),
    "kenms": ("KENMS", 3.2538, 101.7349),
    "koed": ("KOED", 3.2545, 101.7362),
    "koe": ("KOE", 3.2562, 101.7318),
    "kict": ("KICT", 3.253, 101.7312),
    "kirkhs": ("KIRKHS", 3.2522, 101.7371),
    "mh_al_faruq": ("Mahallah Al-Faruq", 3.2583, 101.739),
    "mh_ali_ibn_abi_talib": ("Mahallah Ali Ibn Abi Talib", 3.2576, 101.7402),
    "mh_aminah": ("Mahallah Aminah", 3.2495, 101.7392),
    "mh_asiah": ("Mahallah Asiah", 3.2488, 101.738),
    "mh_as_siddiq": ("Mahallah As-Siddiq", 3.257, 101.7381),
    "mh_bilal_ibn_rabah": ("Mahallah Bilal Ibn Rabah", 3.259, 101.7372),
    "mh_hafsah": ("Mahallah Hafsah", 3.2501, 101.7401),
    "mh_ruqayyah": ("Mahallah Ruqayyah", 3.2479, 101.7396),
    "mh_uthman_ibn_affan": ("Mahallah Uthman Ibn Affan", 3.2598, 101.7391),
    "mh_zubair_al_awwam": ("Mahallah Zubair Al-Awwam", 3.2581, 101.7361),
    "other": ("Other (describe in description)", 3.254, 101.734),
}
LOOKUP = {}
for _code, _info in LOCATIONS.items():
    LOOKUP[_code.lower()] = _info
    LOOKUP[_info[0].lower()] = _info

SLOTS = ["12 AM - 4 AM", "4 AM - 8 AM", "8 AM - 12 PM", "12 PM - 4 PM", "4 PM - 8 PM", "8 PM - 12 AM"]


# ---- Load ----------------------------------------------------------------------------
def load(db):
    """Fetch every incident (1000 rows per request) as a DataFrame with local time `t`,
    readable `zone`, `lat` and `lng`."""
    cols = f"{TIME_COL},{ZONE_COL}"
    print(f"Reading table '{TABLE}', columns: {cols}")
    rows, start = [], 0
    while True:
        page = (db.table(TABLE).select(cols)
                  .order(TIME_COL)
                  .range(start, start + 999).execute().data)
        if not page:
            break
        rows += page
        start += len(page)
    df = pd.DataFrame(rows)
    if df.empty:
        return df

    # incident_at is a UTC timestamp: convert to Malaysian local time
    df["t"] = pd.to_datetime(df[TIME_COL], utc=True, format="ISO8601", errors="coerce").dt.tz_convert(TZ)
    df = df.dropna(subset=["t"])

    raw = df[ZONE_COL].fillna("Unknown").astype(str).str.strip()
    info = raw.str.lower().map(LOOKUP)
    df["zone"] = [i[0] if isinstance(i, tuple) else r for i, r in zip(info, raw)]
    df["lat"] = [i[1] if isinstance(i, tuple) else None for i in info]
    df["lng"] = [i[2] if isinstance(i, tuple) else None for i in info]
    return df


# ---- Model ---------------------------------------------------------------------------
def fit(series):
    """Grid-search ARIMA(p,d,q), p,q in 0..3 and d in 0..1; keep the lowest AIC."""
    best = None
    for order in itertools.product(range(4), range(2), range(4)):
        try:
            model = ARIMA(series, order=order, trend="c" if order[1] == 0 else "n").fit()
        except Exception:
            continue
        if best is None or model.aic < best.aic:
            best = model
    if best is None:
        raise SystemExit("ARIMA could not fit this data.")
    return best


def change(now, before):
    """Percent change, or None when there is nothing to compare with."""
    return int(round((now - before) / before * 100)) if before else None


ZONE_WINDOW = 30  # days: each zone is compared with the 30 days before (weekly counts are too small)


def zone_change(now, before):
    """Like change(), but always returns a number: 0 -> 0 is 0%, and 0 -> n is +100%."""
    if before:
        return int(round((now - before) / before * 100))
    return 100 if now else 0


def heat_points(recent, limit=2000):
    """[[lat, lng, incident_count], ...] for the map (incidents merged into ~11 m cells)."""
    pts = recent[["lat", "lng"]].apply(pd.to_numeric, errors="coerce").dropna()
    cells = pts.round(4).value_counts()  # busiest first
    return [[float(a), float(b), int(n)] for (a, b), n in cells.head(limit).items()]


# ---- Build the payload ---------------------------------------------------------------
def build(df, horizon):
    today = pd.Timestamp.now(TZ).normalize()
    df = df[df.t < today]  # today is still incomplete
    if df.empty:
        raise SystemExit("No incidents before today.")

    # daily incident counts, with zero-count days filled in
    days = pd.date_range(df.t.min().normalize(), today - pd.Timedelta(days=1), freq="D")
    daily = df.groupby(df.t.dt.normalize()).size().reindex(days, fill_value=0).astype(float)
    if len(daily) < 30:
        raise SystemExit(f"Need at least 30 days of history, found {len(daily)}.")

    # forecast (first step is today, so skip it)
    result = fit(daily).get_forecast(horizon + 1)
    mean = result.predicted_mean.iloc[1:].clip(lower=0)
    ci = result.conf_int().iloc[1:].clip(lower=0)

    # time-of-day x weekday risk grid from the last 90 days (6 four-hour slots x 7 days, 0-5)
    recent = df[df.t >= today - pd.Timedelta(days=90)]
    counts = (pd.crosstab(recent.t.dt.hour // 4, recent.t.dt.dayofweek)
                .reindex(index=range(6), columns=range(7), fill_value=0))
    seen = (pd.Series(days[days >= today - pd.Timedelta(days=90)].dayofweek)
              .value_counts().reindex(range(7), fill_value=1))
    rate = counts / seen
    levels = (rate / max(rate.values.max(), 1e-9) * 5).round().astype(int)

    # per-zone ranking (last 90 days) and trend (last `horizon` days vs the `horizon` before)
    zones = []
    top = recent["zone"].value_counts()
    for name, n in top.items():
        z = df[df.zone == name]
        now = int((z.t >= today - pd.Timedelta(days=ZONE_WINDOW)).sum())
        before = int((z.t >= today - pd.Timedelta(days=2 * ZONE_WINDOW)).sum()) - now
        share = n / top.iloc[0]
        lat = pd.to_numeric(z["lat"], errors="coerce").mean()
        lng = pd.to_numeric(z["lng"], errors="coerce").mean()
        ok = pd.notna(lat) and pd.notna(lng)
        zones.append({
            "name": str(name),
            "level": "High" if share > 0.66 else "Medium" if share > 0.33 else "Low",
            "change": zone_change(now, before),
            "lat": float(lat) if ok else None,
            "lng": float(lng) if ok else None,
        })

    total = float(mean.sum())
    point = lambda d, v: {"date": d.date().isoformat(), "value": round(float(v), 1)}
    have_prev = len(daily) >= horizon
    return {
        "history": [point(d, v) for d, v in daily.tail(max(8, horizon)).items()],
        "forecast": [{**point(d, v), "lower": round(float(lo), 1), "upper": round(float(hi), 1)}
                     for d, v, (lo, hi) in zip(mean.index, mean, ci.values)],
        "timeRisk": levels.values.tolist(),
        "zones": zones,
        "heat": heat_points(recent),
        "summary": {
            "total": round(total),
            "average": round(total / horizon, 1),
            "change": change(total, daily.tail(horizon).sum()) if have_prev else None,
            "averageChange": change(total / horizon, daily.tail(horizon).mean()) if have_prev else None,
            "peak": SLOTS[int(rate[[0, 1, 2, 3, 4]].sum(axis=1).idxmax())],
        },
    }


# ---- Main ----------------------------------------------------------------------------
if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    data = load(db)
    if data.empty:
        raise SystemExit(f"No rows in table '{TABLE}'.")
    for h in (7, 30):
        payload = build(data, h)
        if "--dry-run" in sys.argv:
            print(h, json.dumps(payload["summary"]))
        else:
            db.table("predictions").upsert({
                "horizon": h,
                "payload": payload,
                "generated_at": datetime.now(timezone.utc).isoformat(),
            }).execute()
            print(f"Saved {h}-day forecast")