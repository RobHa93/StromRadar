import type { DataMeta } from '@stromradar/shared';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatDateTime } from '../utils/format';

export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-xl bg-line/60 ${className}`} />;
}

/** Shown when the server serves older data because LINDAS did not answer. */
export function StaleNotice({
  meta,
  className = '',
}: {
  meta: DataMeta | undefined;
  className?: string;
}) {
  if (!meta?.stale) return null;
  return (
    <p
      className={`flex gap-2 rounded-xl bg-amber-tint px-3 py-2 text-sm text-amber-dark ${className}`}
    >
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      Die Daten konnten nicht aktualisiert werden. Angezeigt wird der Stand vom{' '}
      {formatDateTime(meta.fetchedAt)}.
    </p>
  );
}

export function ErrorState({
  message = 'Die Daten konnten nicht geladen werden.',
  detail,
  onRetry,
}: {
  message?: string;
  detail?: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="rounded-2xl border border-line bg-surface px-5 py-8 text-center">
      <CircleAlert aria-hidden className="mx-auto mb-3 size-6 text-danger" />
      <p className="font-medium">{message}</p>
      {detail && <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">{detail}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-full bg-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-petrol-dark active:scale-[0.98]"
        >
          Erneut versuchen
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-5 py-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-ink-muted">{children}</div>}
    </div>
  );
}

export function FetchedAt({ meta }: { meta: DataMeta | undefined }) {
  if (!meta) return null;
  return <span>Abgerufen {formatDateTime(meta.fetchedAt)}</span>;
}
