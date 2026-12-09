/**
 * Equipment catalog definitions (inverters, batteries, PV modules) in canonical units.
 */
export const EQUIPMENT_CATALOG_VERSION = '0.1.0';

export type EquipmentCategory = 'inverter' | 'battery' | 'pv_module';

/**
 * Placeholder pure function: returns supported solar equipment categories.
 */
export function getSupportedCategories(): readonly EquipmentCategory[] {
  return ['inverter', 'battery', 'pv_module'];
}
