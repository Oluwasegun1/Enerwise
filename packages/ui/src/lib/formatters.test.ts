import { describe, expect, it } from 'vitest';
import { resolveDataValueDisplay } from '../components/energy/DataValue';
import {
  formatEnergyFromWh,
  formatNairaFromKobo,
  formatPower,
  formatPowerFlow,
  formatUnitCost,
} from './formatters';

describe('Energy Intelligence unit formatters', () => {
  it('switches power from W to kW at 1,000 W', () => {
    expect(formatPower(150)).toBe('150 W');
    expect(formatPower(999)).toBe('999 W');
    expect(formatPower(1000)).toBe('1.00 kW');
    expect(formatPower(1360)).toBe('1.36 kW');
  });

  it('formats canonical Wh as kWh with period', () => {
    expect(formatEnergyFromWh(6000, 'day', 1)).toBe('6.0 kWh/day');
    expect(formatEnergyFromWh(1260, 'day', 2)).toBe('1.26 kWh/day');
  });

  it('formats integer kobo as Naira with leading symbol and thousands separators', () => {
    expect(formatNairaFromKobo(400_000_000)).toBe('₦4,000,000');
    expect(formatNairaFromKobo(18_000_000)).toBe('₦180,000');
    expect(() => formatNairaFromKobo(12.5)).toThrow('integer kobo');
  });

  it('never infers unit cost when kWh basis is missing or non-positive', () => {
    expect(formatUnitCost(20_950, null)).toEqual({
      state: 'unavailable',
      text: 'Unavailable: kWh basis not entered',
    });
    expect(formatUnitCost(20_950, 0)).toEqual({
      state: 'unavailable',
      text: 'Unavailable: kWh basis not entered',
    });
    expect(formatUnitCost(20_950, 1000)).toEqual({
      state: 'measured',
      text: '₦209.5/kWh',
    });
  });

  it('labels directional power flows with words instead of a bare minus sign', () => {
    expect(formatPowerFlow(-400)).toBe('Export 400 W');
    expect(formatPowerFlow(1400)).toBe('Import 1.4 kW');
  });

  it('resolves DataValue display for unavailable, gap, and measured figures', () => {
    expect(
      resolveDataValueDisplay({
        state: 'unavailable',
        unavailableReason: 'kWh not entered',
      })
    ).toEqual({
      isUnavailable: true,
      headline: '—',
      unitText: null,
      reasonText: 'Unavailable: kWh not entered',
    });

    expect(
      resolveDataValueDisplay({
        state: 'measured',
        value: '₦209.5',
        unit: '/kWh',
      })
    ).toEqual({
      isUnavailable: false,
      headline: '₦209.5',
      unitText: '/kWh',
      reasonText: null,
    });
  });
});
