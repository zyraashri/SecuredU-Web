const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zm0 0v14m6-12v14',
  bar: 'M4 20h16M7 20v-7M12 20V5M17 20v-10',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  forecast: 'M4 4v16h16M7 15l3-4 3 2m2-3 1-1m2-2 1-1',
  clock: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  pin: 'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zm0-9a2 2 0 100-4 2 2 0 000 4z',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8 12l3 3 5-6',
  alert: 'M12 4 2 20h20zM12 10v4M12 17h.01',
  close: 'M18 6 6 18M6 6l12 12',
  refresh: 'M20 7v5h-5M4 17v-5h5M5.6 9a7 7 0 0111.8-2L20 12M4 12l2.6 5a7 7 0 0011.8-2',
  search: 'm21 21-4.3-4.3M10.8 18a7.2 7.2 0 110-14.4 7.2 7.2 0 010 14.4z',
  chevron: 'm9 18 6-6-6-6',
};

export default function Icon({ name, size = 20 }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name] ?? PATHS.alert} />
    </svg>
  );
}
