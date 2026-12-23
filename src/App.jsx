import { Route, Routes } from 'react-router-dom';
import './App.css';
import Card from './components/Card.jsx';
import PageHeader from './components/PageHeader.jsx';
import MainLayout from './layouts/MainLayout.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import NotFound from './pages/NotFound.jsx';
import PredictionPage from './pages/PredictionPage.jsx';
import PowerBiPage from './pages/PowerBIPage.jsx';
import SOSAlertsPage from './pages/SOSAlertsPage.jsx';

// Power BI reports are configured through .env.local.
const PBI_PAGES = [
  {
    path: 'heatmap',
    title: 'Heat map',
    src: import.meta.env.VITE_PBI_HEATMAP_URL,
    envName: 'VITE_PBI_HEATMAP_URL',
  },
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

// Incidents remains a placeholder until its management workflow is implemented.
function ComingSoon({ title }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <p className="empty">Coming soon</p>
      </Card>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="sos-alerts" element={<SOSAlertsPage />} />
        <Route path="incidents" element={<ComingSoon title="Incidents" />} />

        {PBI_PAGES.map((page) => (
          <Route key={page.path} path={page.path} element={<PowerBiPage {...page} />} />
        ))}

        <Route path="prediction" element={<PredictionPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
