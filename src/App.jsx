import { Navigate, Route, Routes } from 'react-router-dom';
import './App.css';
import MainLayout from './layouts/MainLayout.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import IncidentDetailsPage from './pages/IncidentDetailsPage.jsx';
import NotFound from './pages/NotFound.jsx';
import PredictionPage from './pages/PredictionPage.jsx';
import PowerBiPage from './pages/PowerBIPage.jsx';
import SOSAlertsPage from './pages/SOSAlertsPage.jsx';
import AnnouncementsPage from './pages/AnnouncementsPage.jsx';

// Power BI reports are configured through .env.local.
const PBI_PAGES = [
  {
    path: 'analytics',
    title: 'Executive Analytics Dashboard',
    src: import.meta.env.VITE_PBI_ANALYTICS_URL,
    envName: 'VITE_PBI_ANALYTICS_URL',
  },
  {
    path: 'trends',
    title: 'Incident Trends Analysis',
    src: import.meta.env.VITE_PBI_TRENDS_URL,
    envName: 'VITE_PBI_TRENDS_URL',
  },
];

export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="sos-alerts" element={<SOSAlertsPage />} />
        <Route path="heatmap" element={<Navigate to="/sos-alerts" replace />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="incidents" element={<IncidentsPage />} />
        <Route path="incidents/:id" element={<IncidentDetailsPage />} />

        {PBI_PAGES.map((page) => (
          <Route key={page.path} path={page.path} element={<PowerBiPage {...page} />} />
        ))}

        <Route path="prediction" element={<PredictionPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
