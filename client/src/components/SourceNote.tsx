import { formatDate } from '../utils/format';

const link = 'underline decoration-line underline-offset-2 hover:text-ink';

/** Attribution and the notes every price needs (docs/API-RESEARCH.md, chapter 6). */
export function SourceNote({
  className = '',
  sourceModified,
}: {
  className?: string;
  sourceModified?: string | null;
}) {
  return (
    <div className={`space-y-1.5 text-xs leading-relaxed text-ink-muted ${className}`}>
      <p>
        Tarifdaten:{' '}
        <a
          className={link}
          href="https://www.strompreis.elcom.admin.ch/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Eidgenössische Elektrizitätskommission ElCom
        </a>{' '}
        über{' '}
        <a
          className={link}
          href="https://lindas.admin.ch/"
          target="_blank"
          rel="noopener noreferrer"
        >
          LINDAS
        </a>
        {sourceModified && `, Stand ${formatDate(sourceModified)}`}. Karte, Gemeindegrenzen und
        Ortssuche:{' '}
        <a
          className={link}
          href="https://www.swisstopo.admin.ch/"
          target="_blank"
          rel="noopener noreferrer"
        >
          swisstopo
        </a>
        , BFS.
      </p>
      <p>
        Alle Preise exkl. MwSt. Kosten sind Schätzungen. In der Grundversorgung können Haushalte
        ihren Stromlieferanten nicht frei wählen; StromRadar dient der Information.
      </p>
    </div>
  );
}
