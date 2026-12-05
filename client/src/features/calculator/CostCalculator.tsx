import { Info } from 'lucide-react';
import { useId, useState } from 'react';
import { formatChf, formatChfDelta, formatKwh, formatRp } from '../../utils/format';
import { estimate, parseKwh, PRESETS_KWH, profileDeviation, SLIDER_MAX_KWH } from './calculator';

export interface CalculatorPrice {
  label: string;
  /** Rp./kWh */
  total: number;
}

interface Props {
  /** First entry is the reference; the others are shown as differences to it. */
  prices: CalculatorPrice[];
  /** Previous year of the reference, for the year-on-year difference. */
  previous?: { year: number; total: number } | null;
  profileKwh: number;
  profileId: string;
}

/**
 * Annual cost estimate for an individual consumption. Linear with the profile price,
 * because ElCom publishes average prices per profile that already include fixed fees.
 */
export function CostCalculator({ prices, previous, profileKwh, profileId }: Props) {
  const inputId = useId();
  const hintId = useId();
  const [input, setInput] = useState(String(profileKwh));
  const parsed = parseKwh(input);
  const [lastValid, setLastValid] = useState(profileKwh);
  const kwh = parsed ?? lastValid;

  const setKwh = (value: number) => {
    setInput(String(value));
    setLastValid(value);
  };

  const reference = prices[0];
  if (!reference) return null;
  const main = estimate(kwh, reference.total);
  const previousCost = previous ? estimate(kwh, previous.total) : null;
  const deviation = profileDeviation(kwh, profileKwh);

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-end">
        <div>
          <label htmlFor={inputId} className="mb-1.5 block text-xs font-medium text-ink-muted">
            Jahresverbrauch
          </label>
          <div className="flex items-center rounded-xl border border-line bg-surface focus-within:border-petrol">
            <input
              id={inputId}
              inputMode="numeric"
              value={input}
              aria-describedby={hintId}
              aria-invalid={parsed === null}
              onChange={(event) => {
                setInput(event.target.value);
                const value = parseKwh(event.target.value);
                if (value !== null) setLastValid(value);
              }}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-2.5 text-base font-medium focus:outline-none"
            />
            <span className="pr-3.5 text-sm text-ink-muted">kWh</span>
          </div>
        </div>
        <div>
          <input
            type="range"
            min={500}
            max={SLIDER_MAX_KWH}
            step={100}
            value={Math.min(kwh, SLIDER_MAX_KWH)}
            onChange={(event) => setKwh(Number(event.target.value))}
            aria-label="Jahresverbrauch in kWh"
            className="w-full accent-petrol"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PRESETS_KWH.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={kwh === preset}
                onClick={() => setKwh(preset)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  kwh === preset
                    ? 'border-petrol bg-petrol text-white'
                    : 'border-line bg-surface hover:border-ink-muted'
                }`}
              >
                {formatKwh(preset)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p id={hintId} className="mt-1.5 min-h-4 text-xs text-danger">
        {parsed === null && 'Bitte eine Zahl zwischen 0 und 100’000 kWh eingeben.'}
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-amber-tint p-4">
          <dt className="text-xs font-medium text-amber-dark">Geschätzt pro Jahr</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight">{formatChf(main.annual)}</dd>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <dt className="text-xs font-medium text-ink-muted">Geschätzt pro Monat</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight">{formatChf(main.monthly)}</dd>
        </div>
      </dl>

      {(previousCost || prices.length > 1) && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {previous && previousCost && (
            <li className="flex justify-between gap-3">
              <span className="text-ink-muted">Gegenüber {previous.year}</span>
              <span className="font-medium">
                {formatChfDelta(main.annual - previousCost.annual)} pro Jahr
              </span>
            </li>
          )}
          {prices.slice(1).map((other) => {
            const otherCost = estimate(kwh, other.total);
            return (
              <li key={other.label} className="flex justify-between gap-3">
                <span className="text-ink-muted">
                  {other.label} ({formatRp(other.total)})
                </span>
                <span className="font-medium whitespace-nowrap">
                  {formatChfDelta(otherCost.annual - main.annual)} pro Jahr
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 flex gap-2 text-xs leading-relaxed text-ink-muted">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span>
          Schätzung: Verbrauch × Preis von {reference.label} ({formatRp(reference.total)}, Profil{' '}
          {profileId}, exkl. MwSt.). Der Preis ist ein Durchschnitt für {formatKwh(profileKwh)} und
          enthält Grundgebühren.
          {deviation === 'lower' &&
            ' Bei deutlich kleinerem Verbrauch sind die effektiven Kosten eher höher.'}
          {deviation === 'higher' &&
            ' Bei deutlich grösserem Verbrauch sind die effektiven Kosten eher tiefer.'}{' '}
          Massgebend ist das Tarifblatt deines Netzbetreibers.
        </span>
      </p>
    </div>
  );
}
