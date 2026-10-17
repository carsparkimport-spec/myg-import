import type { BelgianFuel } from './belgian-registration';

export type BelgianVehiclePrefill = {
  fuel?: BelgianFuel;
  kw?: string;
  fiscalHp?: string;
  mma?: string;
  euro?: string;
  firstRegistration?: string;
  co2?: string;
  co2Standard?: 'WLTP' | 'NEDC';
  walloonHybridCo2?: string;
  walloonHybridStandard?: 'WLTP' | 'NEDC';
};

const plain = (value: unknown) => typeof value === 'string'
  ? value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  : '';

function numberWithUnit(value: unknown, unit: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  // Reject ranges, approximations, combined powers and other ambiguous descriptions.
  const match = value.trim().match(new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*${unit}$`, 'i'));
  return match && Number(match[1].replace(',', '.')) > 0
    ? String(Number(match[1].replace(',', '.'))) : undefined;
}

function documentNumber(value: unknown, unit: string): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+(?:[.,]\d+)?$/.test(value.trim())) {
    return numberWithUnit(`${value.trim()} ${unit}`, unit);
  }
  return numberWithUnit(value, unit);
}

function fullDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const french = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = french ? `${french[3]}-${french[2]}-${french[1]}` : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : undefined;
}

function emissions(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const match = value.trim().match(/^(\d+(?:[.,]\d+)?)\s*g\/km\s+(WLTP|NEDC)$/i);
  return match && Number(match[1].replace(',', '.')) > 0
    ? { value: String(Number(match[1].replace(',', '.'))), standard: match[2].toUpperCase() as 'WLTP' | 'NEDC' }
    : undefined;
}

/** Only explicit document-compatible data; never infer fiscal HP, F1 or a date from a year. */
export function getBelgianVehiclePrefill(vehicle: {
  fuel?: unknown;
  details?: unknown;
}): BelgianVehiclePrefill {
  const details = vehicle.details && typeof vehicle.details === 'object'
    ? vehicle.details as Record<string, unknown> : {};
  const fuelText = plain(vehicle.fuel);
  const fuels: Record<string, BelgianFuel> = {
    essence: 'essence', gasoline: 'essence', diesel: 'diesel',
    electrique: 'electrique', electric: 'electrique', hydrogene: 'hydrogene',
    'hybride essence': 'hybride-essence', 'hybride rechargeable essence': 'hybride-essence',
    'hybrid electric/gasoline': 'hybride-essence', 'plug-in hybrid gasoline': 'hybride-essence',
    'essence mild-hybrid': 'hybride-essence',
    'hybride diesel': 'hybride-diesel', 'hybride rechargeable diesel': 'hybride-diesel',
    'plug-in hybrid diesel': 'hybride-diesel', 'hybrid electric/diesel': 'hybride-diesel',
  };
  const fuel = fuels[fuelText];
  const hybrid = fuel === 'hybride-essence' || fuel === 'hybride-diesel';
  // Unknown hybrid fuel is also treated conservatively, not assumed to be petrol.
  const possiblyHybrid = hybrid || /hybrid|phev/.test(fuelText);
  let kw = documentNumber(details['Puissance P2'], 'kW');
  if (!kw && possiblyHybrid) kw = documentNumber(details['Puissance thermique'], 'kW');
  if (!kw && !possiblyHybrid) {
    kw = numberWithUnit(details.Puissance, 'kW');
    const power = typeof details.Puissance === 'string'
      ? details.Puissance.match(/^\d+\s*ch\s*\((\d+(?:[.,]\d+)?)\s*kW\)$/i) : null;
    if (!kw && power) kw = numberWithUnit(`${power[1]} kW`, 'kW');
  }
  const co2 = emissions(details.CO2 ?? details['Émissions CO₂']);
  const simpleCo2 = emissions(details['CO2 combiné simple']);
  const euro = typeof details['Norme Euro'] === 'string'
    ? details['Norme Euro'].match(/^(?:Euro\s*)?([0-6])(?:[a-d](?:-temp)?)?$/i) : null;
  return {
    fuel, kw,
    fiscalHp: documentNumber(details['CV fiscaux belges'], 'CV'),
    mma: documentNumber(details['MMA F1'], 'kg'),
    euro: euro?.[1],
    firstRegistration: fullDate(details['1re immatriculation']),
    co2: co2?.value,
    co2Standard: co2?.standard,
    walloonHybridCo2: simpleCo2?.value,
    walloonHybridStandard: simpleCo2?.standard,
  };
}
