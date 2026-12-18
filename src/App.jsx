import { Route, Routes } from 'react-router-dom';
import './App.css';
import Card from './components/Card.jsx';
import PageHeader from './components/PageHeader.jsx';
import MainLayout from './layouts/MainLayout.jsx';
import NotFound from './pages/NotFound.jsx';
import PredictionPage from './pages/PredictionPage.jsx';
import PowerBiPage from './pages/PowerBIPage.jsx';

// My Power BI pages. Each one shows a report; the link comes from .env.local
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

// ---- TEMPORARY placeholder for pages that are not built yet (Dashboard, Incidents). ----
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
        {/* Dashboard is the home page. Placeholder for now, same as Incidents. */}
        <Route index element={<ComingSoon title="Dashboard" />} />

        {/* TEMPORARY placeholder (teammate's page) */}
        <Route path="incidents" element={<ComingSoon title="Incidents" />} />

        {/* My pages (Power BI) */}
        {PBI_PAGES.map((p) => (
          <Route key={p.path} path={p.path} element={<PowerBiPage {...p} />} />
        ))}

        {/* Prediction is built in React; data comes from Supabase */}
        <Route path="prediction" element={<PredictionPage />} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}