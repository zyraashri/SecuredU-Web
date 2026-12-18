const iso = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

// Sample incident clusters for the map (approximate spots, for the design preview only).
function demoHeat() {
  const cells = new Map();
  const clusters = [
    [3.2565, 101.7325, 260, 0.0009], // Mahallah Ruqayyah (lots of incidents)
    [3.251, 101.7345, 90, 0.0008], // KAED
    [3.2552, 101.736, 40, 0.0008], // Mahallah Aminah (few incidents)
  ];
  clusters.forEach(([lat, lng, count, spread]) => {
    for (let i = 0; i < count; i++) {
      // adding 3 random numbers makes a soft cluster, thicker in the middle
      const bump = () => (Math.random() + Math.random() + Math.random() - 1.5) * spread;
      const key = `${(lat + bump()).toFixed(4)},${(lng + bump()).toFixed(4)}`;
      cells.set(key, (cells.get(key) ?? 0) + 1);
    }
  });
  // [[lat, lng, number of incidents in that spot], ...]
  return [...cells].map(([key, n]) => [...key.split(',').map(Number), n]);
}

// Made-up numbers, for previewing the design only.
export function demoPrediction(horizon) {
  const days = Math.max(8, horizon);
  const history = Array.from({ length: days }, (_, i) => ({
    date: iso(i - days), value: Math.round(8 + i * (6 / days) + 3 * Math.sin(i)),
  }));
  const forecast = Array.from({ length: horizon }, (_, i) => {
    const value = Math.round(13 + 2 * Math.sin(i / 1.5) + i / 10);
    return { date: iso(i + 1), value, lower: value - 4, upper: value + 5 };
  });
  const total = forecast.reduce((sum, p) => sum + p.value, 0);
  return {
    generatedAt: new Date().toISOString(),
    history,
    forecast,
    timeRisk: [0, 1, 2, 3, 4, 5].map((r) => Array.from({ length: 7 }, (_, c) => (r < 2 ? (r + c) % 2 : r))),
    heat: demoHeat(),
    zones: [
      { name: 'Mahallah Ruqayyah', level: 'High', change: 18, lat: 3.2565, lng: 101.7325 },
      { name: 'KAED', level: 'Medium', change: 3, lat: 3.251, lng: 101.7345 },
      { name: 'Mahallah Aminah', level: 'Low', change: -5, lat: 3.2552, lng: 101.736 },
    ],
    summary: { total, average: Math.round((total / horizon) * 10) / 10, change: 5, averageChange: 5, peak: '8 PM - 12 AM' },
  };
}