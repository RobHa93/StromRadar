import { Map as MapIcon, Scale } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink, useSearchParams } from 'react-router';
import { CATEGORY_PARAM, YEAR_PARAM } from '../features/selection/useSelection';
import { SourceNote } from './SourceNote';

export function Logo() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2 rounded-md font-semibold tracking-tight text-ink"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-7">
        <circle cx="12" cy="12" r="10.5" fill="none" stroke="var(--color-line)" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="6" fill="none" stroke="var(--color-petrol)" strokeWidth="1.5" />
        <path d="M13.2 6.8 9.8 12.6h2.6l-1.2 4.6 3.6-6h-2.7z" fill="var(--color-amber)" />
      </svg>
      <span className="text-lg">StromRadar</span>
    </Link>
  );
}

/** Keeps year and category when switching pages. */
function useCarriedParams(): string {
  const [params] = useSearchParams();
  const carried = new URLSearchParams();
  for (const key of [YEAR_PARAM, CATEGORY_PARAM]) {
    const value = params.get(key);
    if (value) carried.set(key, value);
  }
  const text = carried.toString();
  return text ? `?${text}` : '';
}

export function AppHeader({ className = '' }: { className?: string }) {
  const search = useCarriedParams();
  const link = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive ? 'bg-petrol-tint text-petrol' : 'text-ink-muted hover:text-ink'
    }`;
  return (
    <header className={`flex h-16 items-center justify-between gap-4 ${className}`}>
      <Logo />
      <nav aria-label="Hauptnavigation" className="flex items-center gap-1">
        <NavLink to={`/karte${search}`} className={link}>
          <MapIcon aria-hidden className="size-4" />
          Karte
        </NavLink>
        <NavLink to={`/vergleich${search}`} className={link}>
          <Scale aria-hidden className="size-4" />
          Vergleich
        </NavLink>
      </nav>
    </header>
  );
}

/** Standard page frame for content pages (not the full-screen map). */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="border-b border-line bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/75">
        <AppHeader className="mx-auto max-w-6xl px-4 sm:px-6" />
      </div>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-line">
        <SourceNote className="mx-auto max-w-6xl px-4 py-6 sm:px-6" />
      </footer>
    </div>
  );
}
