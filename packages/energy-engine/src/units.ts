/** Minutes in one local day. */
export const MINUTES_PER_DAY = 1440;

/** Watts to kilowatts. Formula: kW = W ÷ 1000. */
export function wToKw(watts: number): number {
  return watts / 1000;
}

/** Kilowatts to watts. Formula: W = kW × 1000. */
export function kwToW(kilowatts: number): number {
  return kilowatts * 1000;
}

/** Watt-hours to kilowatt-hours. Formula: kWh = Wh ÷ 1000. */
export function whToKwh(wattHours: number): number {
  return wattHours / 1000;
}

/** Kilowatt-hours to watt-hours. Formula: Wh = kWh × 1000. */
export function kwhToWh(kilowattHours: number): number {
  return kilowattHours * 1000;
}

/** Volt-amperes to kilovolt-amperes. Formula: kVA = VA ÷ 1000. */
export function vaToKva(voltAmperes: number): number {
  return voltAmperes / 1000;
}

/** Kilovolt-amperes to volt-amperes. Formula: VA = kVA × 1000. */
export function kvaToVa(kilovoltAmperes: number): number {
  return kilovoltAmperes * 1000;
}
