/**
 * How a unit pays a utility. Same four choices everywhere: the property form (building
 * defaults), the unit form, and Rent Roll's Who pays table. Stored on a unit as
 * { billingMode, chargeMode, monthlyShare } (see apps/server/src/shared/services/utilityBill.service.js).
 */
export const UTILITY_TYPES = ['electricity', 'water', 'gas', 'internet'];
export const UTILITY_MODE_OPTIONS = [
  { value: 'shared_actual', label: 'Split from building bill' },
  { value: 'shared_fixed', label: 'Fixed amount in rent' },
  { value: 'own_meter', label: 'Own meter (pays separately)' },
  { value: 'none', label: 'Not billed' },
];
export const DEFAULT_UTILITY_MODES = { electricity: 'own_meter', water: 'own_meter', gas: 'none', internet: 'none' };
export const utilityLabel = (type) => type.charAt(0).toUpperCase() + type.slice(1);

/** Starting rows for a form: [{ utilityType, mode, monthlyShare }]. */
export const defaultUtilityRows = (defaults = []) => UTILITY_TYPES.map((utilityType) => {
  const found = defaults.find((d) => d.utilityType === utilityType);
  return { utilityType, mode: found?.mode || DEFAULT_UTILITY_MODES[utilityType], monthlyShare: String(found?.monthlyShare ?? (found?.mode === 'shared_actual' ? 1 : '')) };
});

/** Form rows to a unit's stored entries ("Not billed" has no entry). */
export const rowsToUnitEntries = (rows) => rows.filter((r) => r.mode !== 'none').map((r) => ({
  utilityType: r.utilityType,
  billingMode: r.mode === 'own_meter' ? 'separate_meter' : 'shared_meter',
  chargeMode: r.mode === 'shared_actual' ? 'actual_bill' : 'fixed_in_rent',
  monthlyShare: r.mode === 'own_meter' ? 0 : Number(r.monthlyShare) || (r.mode === 'shared_actual' ? 1 : 0),
}));

/** Form rows to a property's defaults. */
export const rowsToDefaults = (rows) => rows.map((r) => ({ utilityType: r.utilityType, mode: r.mode, monthlyShare: Number(r.monthlyShare) || 0 }));
