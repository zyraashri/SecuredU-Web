const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  megaphone: 'M3 11v2a2 2 0 002 2h2l5 4V5l-5 4H5a2 2 0 00-2 2zm11-3a5 5 0 010 8m3-11a9 9 0 010 14',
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
  file: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M8 13h8M8 17h8',
  image: 'M4 4h16v16H4zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-5-5L5 20',
  external: 'M14 3h7v7M10 14 21 3M19 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h6',
  check: 'M20 6 9 17l-5-5',
  inbox: 'M4 4h16v16H4zM4 13h4l2 3h4l2-3h4',
  info: 'M12 16v-4M12 8h.01M22 12a10 10 0 11-20 0 10 10 0 0120 0z',
  user: 'M20 21a8 8 0 00-16 0m8-10a4 4 0 100-8 4 4 0 000 8z',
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
