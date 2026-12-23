import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import logo from '../assets/SecuredU_logo.png';
import GlobalSosMonitor from '../components/GlobalSosMonitor.jsx';

const NAV = [
  {
    heading: 'Monitor',
    items: [
      { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
      { to: '/sos-alerts', label: 'SOS Alerts', icon: 'alert' },
      { to: '/announcements', label: 'Announcements', icon: 'megaphone' },
      { to: '/incidents', label: 'Incidents', icon: 'list' },
    ],
  },
  {
    heading: 'Analyse',
    items: [
      { to: '/analytics', label: 'Executive Analytics', icon: 'bar' },
      { to: '/trends', label: 'Incident Trends', icon: 'trend' },
      { to: '/prediction', label: 'Prediction', icon: 'forecast' },
    ],
  },
];

export default function MainLayout() {
  const isWide = useMediaQuery('(min-width: 960px)');
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navOpen = isWide ? desktopOpen : mobileOpen;
  const toggleNav = () => (isWide ? setDesktopOpen((v) => !v) : setMobileOpen((v) => !v));
  const closeMobileNav = () => setMobileOpen(false);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <header className="topbar">
        <button
          type="button"
          className="topbar__menu"
          onClick={toggleNav}
          aria-label={navOpen ? 'Hide navigation' : 'Show navigation'}
          aria-expanded={navOpen}
          aria-controls="sidebar"
        >
          <Icon name="menu" size={24} />
        </button>
        <img src={logo} alt="" className="topbar__logo" />
        <span className="topbar__title">SecuredU Monitoring System</span>
        <GlobalSosMonitor />
      </header>

      <div className="shell__body">
        <nav id="sidebar" className="sidebar" data-open={navOpen} aria-label="Main">
          {NAV.map((group) => (
            <div key={group.heading} className="nav__group">
              <p className="nav__heading">{group.heading}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="nav__link"
                  onClick={closeMobileNav}
                >
                  <Icon name={item.icon} size={20} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        {navOpen && !isWide && (
          <button
            type="button"
            className="scrim"
            aria-label="Close navigation"
            onClick={closeMobileNav}
          />
        )}

        <main id="main" className="main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
