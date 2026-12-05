import { percentChange } from '@stromradar/shared';
import { useId, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatPercentDelta, formatRpDelta, formatRpValue } from '../../utils/format';
import { GRID_COLOR, REFERENCE_COLOR, SERIES_COLORS } from './palette';

export interface HistorySeries {
  key: string;
  name: string;
  /** year → Rp./kWh; missing years stay missing (no interpolation). */
  values: Map<number, number | null>;
  /** Medians are reference lines: dashed. */
  reference?: boolean;
  color?: string;
}

interface Props {
  years: number[];
  series: HistorySeries[];
  /** Years marked as "Vorschau" in the tooltip. */
  futureYears?: number[];
  height?: number;
}

type Row = { year: number } & Record<string, number | null>;

export function toRows(years: number[], series: HistorySeries[]): Row[] {
  return years.map((year) => {
    const row: Row = { year } as Row;
    for (const s of series) row[s.key] = s.values.get(year) ?? null;
    return row;
  });
}

/** Line chart with one shared y axis in Rp./kWh; gaps stay visible as gaps. */
export function HistoryChart({ years, series, futureYears = [], height = 300 }: Props) {
  const rows = toRows(years, series);
  const tableId = useId();
  const [showTable, setShowTable] = useState(false);
  const colored = series.map((s, i) => ({
    ...s,
    color:
      s.color ??
      (s.reference
        ? REFERENCE_COLOR
        : (SERIES_COLORS[i % SERIES_COLORS.length] ?? SERIES_COLORS[0])),
  }));

  return (
    <div>
      <div style={{ height }} aria-hidden={showTable}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={GRID_COLOR} vertical={false} />
            <XAxis
              dataKey="year"
              tickLine={false}
              axisLine={{ stroke: GRID_COLOR }}
              tick={{ fontSize: 12, fill: REFERENCE_COLOR }}
              minTickGap={16}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: REFERENCE_COLOR }}
              tickFormatter={(v: number) => formatRpValue(v).replace(/\.00$/, '')}
              domain={['auto', 'auto']}
              width={48}
            />
            <Tooltip
              content={(props) => (
                <HistoryTooltip {...props} series={colored} rows={rows} futureYears={futureYears} />
              )}
              cursor={{ stroke: REFERENCE_COLOR, strokeDasharray: '3 3' }}
            />
            <Legend
              iconType="plainline"
              wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              // Series order, not alphabetical; text in the text colour, the icon carries identity.
              itemSorter={(item) => colored.findIndex((s) => s.key === item.dataKey)}
              formatter={(value) => <span style={{ color: '#1b2a30' }}>{value}</span>}
            />
            {colored.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.name}
                type="monotone"
                stroke={s.color}
                strokeWidth={2}
                strokeDasharray={s.reference ? '5 4' : undefined}
                dot={s.reference ? false : { r: 3, strokeWidth: 0, fill: s.color }}
                activeDot={{ r: 5, stroke: '#ffffff', strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <button
        type="button"
        aria-expanded={showTable}
        aria-controls={tableId}
        onClick={() => setShowTable((v) => !v)}
        className="mt-2 text-xs font-medium text-petrol underline-offset-2 hover:underline"
      >
        {showTable ? 'Tabelle ausblenden' : 'Werte als Tabelle anzeigen'}
      </button>
      {showTable && (
        <div id={tableId} className="mt-2 max-h-80 overflow-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Preisentwicklung in Rp./kWh</caption>
            <thead className="sticky top-0 bg-paper text-left text-xs text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-2">
                  Jahr
                </th>
                {colored.map((s) => (
                  <th key={s.key} scope="col" className="px-3 py-2 text-right">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((row) => (
                <tr key={row.year} className="border-t border-line">
                  <th scope="row" className="px-3 py-1.5 text-left font-medium">
                    {row.year}
                  </th>
                  {colored.map((s) => (
                    <td key={s.key} className="px-3 py-1.5 text-right">
                      {row[s.key] == null ? 'k. A.' : formatRpValue(row[s.key] as number)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function HistoryTooltip({
  active,
  label,
  series,
  rows,
  futureYears,
}: {
  active?: boolean;
  label?: string | number;
  series: (HistorySeries & { color: string })[];
  rows: Row[];
  futureYears: number[];
}) {
  if (!active || label === undefined) return null;
  const year = Number(label);
  const index = rows.findIndex((r) => r.year === year);
  const row = rows[index];
  const previous = rows[index - 1];
  if (!row) return null;

  return (
    <div className="min-w-48 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm shadow-lg shadow-ink/10">
      <p className="mb-1.5 font-semibold">
        {year}
        {futureYears.includes(year) && (
          <span className="ml-1.5 text-xs font-medium text-amber-dark">Vorschau</span>
        )}
      </p>
      <ul className="space-y-1">
        {series.map((s) => {
          const value = row[s.key];
          const before = previous?.[s.key];
          const change = value != null && before != null ? percentChange(before, value) : null;
          return (
            <li key={s.key} className="flex items-center gap-2">
              <span aria-hidden className="h-0.5 w-3 shrink-0" style={{ background: s.color }} />
              <span className="flex-1 text-ink-muted">{s.name}</span>
              <span className="font-medium">
                {value == null ? 'keine Daten' : formatRpValue(value)}
              </span>
              {!s.reference && change !== null && value != null && before != null && (
                <span className="text-xs text-ink-muted">
                  {formatPercentDelta(change)} ({formatRpDelta(value - before)})
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-xs text-ink-muted">Rp./kWh, exkl. MwSt.</p>
    </div>
  );
}
