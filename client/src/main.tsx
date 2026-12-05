import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import './index.css';
import { PageShell } from './components/Layout';
import { HomePage } from './pages/HomePage';

// Route-based code splitting: Leaflet and Recharts load only on the pages that need them.
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })));
const MunicipalityPage = lazy(() =>
  import('./pages/MunicipalityPage').then((m) => ({ default: m.MunicipalityPage })),
);
const ComparePage = lazy(() =>
  import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })),
);

function NotFound() {
  return (
    <PageShell>
      <h1 className="text-3xl font-semibold">Seite nicht gefunden</h1>
      <p className="mt-2 text-ink-muted">
        Zurück zur{' '}
        <Link to="/" className="font-medium text-petrol underline">
          Startseite
        </Link>
        .
      </p>
    </PageShell>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root missing in index.html');

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<p className="p-8 text-ink-muted">Wird geladen</p>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/karte" element={<MapPage />} />
          <Route path="/gemeinde/:id" element={<MunicipalityPage />} />
          <Route path="/vergleich" element={<ComparePage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
