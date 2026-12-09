/**
 * Units and number formatting utilities following the Energy Intelligence Design System.
 * - Power: canonical watts (W) converted to kW at 1,000 W and above.
 * - Energy: canonical watt-hours (Wh) converted to kWh with explicit period.
 * - Money: integer kobo + ISO currency code, displayed as Naira with leading symbol.
 * - Unit cost: ₦/kWh only when kWh basis is known; otherwise Unavailable with reason.
 * - Flows: explicit words ("Export", "Import"), never a bare minus sign.
 */

export function formatPower(watts: number, precision = 2): string {
  if (Math.abs(watts) >= 1000) {
    return `${(watts / 1000).toFixed(precision)} kW`;
  }
  return `${Math.round(watts)} W`;
}

export function formatEnergyFromWh(wh: number, period: string, decimals = 1): string {
  const kwh = wh / 1000;
  return `${kwh.toFixed(decimals)} kWh/${period}`;
}

export function formatNairaFromKobo(kobo: number): string {
  if (!Number.isInteger(kobo)) {
    throw new Error('Money must be passed as an integer kobo value');
  }
  const naira = Math.round(kobo / 100);
  return `₦${naira.toLocaleString('en-US')}`;
}

export function formatUnitCost(
  spendKobo: number,
  energyWh: number | null
): { state: 'measured' | 'unavailable'; text: string } {
  if (energyWh === null || energyWh <= 0) {
    return {
      state: 'unavailable',
      text: 'Unavailable: kWh basis not entered',
    };
  }
  const naira = spendKobo / 100;
  const kwh = energyWh / 1000;
  return {
    state: 'measured',
    text: `₦${(naira / kwh).toFixed(1)}/kWh`,
  };
}

export function formatPowerFlow(watts: number): string {
  const direction = watts < 0 ? 'Export' : 'Import';
  return `${direction} ${formatPower(Math.abs(watts), 1)}`;
}
