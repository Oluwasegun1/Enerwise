import { describe, expect, it } from 'vitest';
import { getSupportedCategories } from './index';

describe('equipment-catalog', () => {
  it('lists the supported core solar equipment categories', () => {
    expect(getSupportedCategories()).toEqual(['inverter', 'battery', 'pv_module']);
  });
});
