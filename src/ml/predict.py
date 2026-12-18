import os, sys, json, itertools, warnings
from datetime import datetime, timezone
import pandas as pd
from pathlib import Path
from dotenv import load_dotenv
from statsmodels.tsa.arima.model import ARIMA
from supabase import create_client

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
TABLE = os.getenv("INCIDENTS_TABLE", "incident_reports")
TIME = os.getenv("TIME_COL", "incident_at")
ZONE = os.getenv("ZONE_COL", "location_code")
LAT, LNG = os.getenv("LAT_COL", "latitude"), os.getenv("LNG_COL", "longitude")
DATE_COL, CLOCK_COL = os.getenv("DATE_COL"), os.getenv("CLOCK_COL")
ORDER = DATE_COL or TIME
TZ = "Asia/Kuala_Lumpur"
SLOTS = ["12 AM - 4 AM", "4 AM - 8 AM", "8 AM - 12 PM", "12 PM - 4 PM", "4 PM - 8 PM", "8 PM - 12 AM"]

def load(db):
    rows, start = [], 0
    while True:
        page = db.table(TABLE).select("*").order(ORDER).range(start, start + 999).execute().data
        if not page:
            return pd.DataFrame(rows)
        rows += page
        start += len(page)

def fit(series):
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

def heat_points(recent, limit=2000):
    """[[lat, lng, incident_count], ...] for the map. Nearby incidents are merged into ~11 m cells."""
    if LAT not in recent or LNG not in recent:
        return []
    pts = recent[[LAT, LNG]].apply(pd.to_numeric, errors="coerce").dropna()
    pts = pts[pts[LAT].between(-90, 90) & pts[LNG].between(-180, 180)]
    cells = pts.round(4).value_counts()  # busiest cells first
    return [[float(a), float(b), int(n)] for (a, b), n in cells.head(limit).items()]

def heat_points(recent, limit=2000):
    """[[lat, lng, incident_count], ...] for the map. Nearby incidents are merged into ~11 m cells."""
    if LAT not in recent or LNG not in recent:
        return []
    pts = recent[[LAT, LNG]].apply(pd.to_numeric, errors="coerce").dropna()
    pts = pts[pts[LAT].between(-90, 90) & pts[LNG].between(-180, 180)]
    cells = pts.round(4).value_counts()  # busiest cells first
    return [[float(a), float(b), int(n)] for (a, b), n in cells.head(limit).items()]

def change(now, before):
    return int(round((now - before) / before * 100)) if before else None

def build(df, horizon):
    df = df.copy()
    if DATE_COL and CLOCK_COL:  # local Malaysian date + time, no time zone stored
        df["t"] = pd.to_datetime(df[DATE_COL].astype(str) + " " + df[CLOCK_COL].astype(str), errors="coerce").dt.tz_localize(TZ)
    else:
        df["t"] = pd.to_datetime(df[TIME], utc=True, format="ISO8601").dt.tz_convert(TZ)
    df = df.dropna(subset=["t"])
    today = pd.Timestamp.now(TZ).normalize()
    df = df[df.t < today]  # today is incomplete
    if df.empty:
        raise SystemExit("No incidents before today.")
    days = pd.date_range(df.t.min().normalize(), today - pd.Timedelta(days=1), freq="D")
    daily = df.groupby(df.t.dt.normalize()).size().reindex(days, fill_value=0).astype(float)
    if len(daily) < 30:
        raise SystemExit(f"Need at least 30 days of history, found {len(daily)}.")
    result = fit(daily).get_forecast(horizon + 1)  # first step is today
    mean, ci = result.predicted_mean.iloc[1:].clip(lower=0), result.conf_int().iloc[1:].clip(lower=0)

    recent = df[df.t >= today - pd.Timedelta(days=90)]
    counts = pd.crosstab(recent.t.dt.hour // 4, recent.t.dt.dayofweek).reindex(index=range(6), columns=range(7), fill_value=0)
    seen = pd.Series(days[days >= today - pd.Timedelta(days=90)].dayofweek).value_counts().reindex(range(7), fill_value=1)
    rate = counts / seen
    levels = (rate / max(rate.values.max(), 1e-9) * 5).round().astype(int)

    zones = []
    if ZONE in df:
        top = recent[ZONE].value_counts()
        for name, n in top.items():
            z = df[df[ZONE] == name]
            now = (z.t >= today - pd.Timedelta(days=horizon)).sum()
            before = (z.t >= today - pd.Timedelta(days=2 * horizon)).sum() - now
            share = n / top.iloc[0]
            lat = pd.to_numeric(z[LAT], errors="coerce").mean() if LAT in z else float("nan")
            lng = pd.to_numeric(z[LNG], errors="coerce").mean() if LNG in z else float("nan")
            ok = pd.notna(lat) and pd.notna(lng)
            zones.append({"name": str(name), "level": "High" if share > 0.66 else "Medium" if share > 0.33 else "Low",
                          "change": change(int(now), int(before)),
                          "lat": float(lat) if ok else None, "lng": float(lng) if ok else None})

    total = float(mean.sum())
    point = lambda d, v: {"date": d.date().isoformat(), "value": round(float(v), 1)}
    return {
        "history": [point(d, v) for d, v in daily.tail(max(8, horizon)).items()],
        "forecast": [{**point(d, v), "lower": round(float(lo), 1), "upper": round(float(hi), 1)}
                     for d, v, (lo, hi) in zip(mean.index, mean, ci.values)],
        "timeRisk": levels.values.tolist(),
        "zones": zones,
        "heat": heat_points(recent),
        "summary": {"total": round(total), "average": round(total / horizon, 1),
                    "change": change(total, daily.tail(horizon).sum()) if len(daily) >= horizon else None,
                    "averageChange": change(total / horizon, daily.tail(horizon).mean()) if len(daily) >= horizon else None,
                    "peak": SLOTS[int(rate[[0, 1, 2, 3, 4]].sum(axis=1).idxmax())]},
    }

if __name__ == "__main__":
    warnings.filterwarnings("ignore")
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    data = load(db)
    if data.empty:
        raise SystemExit(f"No rows in table '{TABLE}'.")
    for h in (7, 30):
        payload = build(data, h)
        if "--dry-run" in sys.argv:
            print(json.dumps(payload["summary"]))
        else:
            db.table("predictions").upsert({"horizon": h, "payload": payload,
                "generated_at": datetime.now(timezone.utc).isoformat()}).execute()
            print(f"Saved {h}-day forecast")