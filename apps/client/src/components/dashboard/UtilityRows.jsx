import React from 'react';
import { UTILITY_MODE_OPTIONS, utilityLabel } from '../../utils/utilityModes';

/** The four-choice utility editor used in the property and unit forms. */
export function UtilityRows({ rows, onChange, idPrefix = 'util' }) {
  const set = (index, patch) => onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={row.utilityType} className="grid grid-cols-[84px_1fr_120px] items-center gap-2">
          <label htmlFor={`${idPrefix}-${row.utilityType}`} className="text-xs font-medium">{utilityLabel(row.utilityType)}</label>
          <select
            id={`${idPrefix}-${row.utilityType}`}
            value={row.mode}
            onChange={(event) => set(index, { mode: event.target.value, monthlyShare: event.target.value === 'shared_actual' ? '1' : '' })}
            className="input px-2"
          >
            {UTILITY_MODE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {row.mode === 'shared_actual' && (
            <input aria-label={`${utilityLabel(row.utilityType)} share of the building bill`} type="number" min="0" step="0.5" value={row.monthlyShare} onChange={(event) => set(index, { monthlyShare: event.target.value })} placeholder="Shares" title="Share of the building bill (1 = one equal share)" className="input w-full px-2" />
          )}
          {row.mode === 'shared_fixed' && (
            <input aria-label={`${utilityLabel(row.utilityType)} monthly amount`} type="number" min="0" step="0.01" value={row.monthlyShare} onChange={(event) => set(index, { monthlyShare: event.target.value })} placeholder="₱ a month" className="input w-full px-2" />
          )}
          {(row.mode === 'own_meter' || row.mode === 'none') && <span className="text-xs text-slate-400">—</span>}
        </div>
      ))}
      <p className="text-xs text-slate-500">Split: charged from the building bill you post in Rent Roll. Fixed: added to rent each month. Own meter: never touched by JPTL.</p>
    </div>
  );
}
