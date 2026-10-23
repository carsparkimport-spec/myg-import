/**
 * Voitures particulières réceptionnées UE, émissions WLTP.
 * Sources administratives consultées le 17/10/2026 :
 * https://www.service-public.gouv.fr/particuliers/actualites/A18021 (tarifs régionaux)
 * https://www.service-public.gouv.fr/particuliers/vosdroits/F35947 (CO2 et historique)
 * https://www.service-public.gouv.fr/particuliers/vosdroits/F35950 (masse)
 * https://www.service-public.gouv.fr/particuliers/vosdroits/F35951 (familles)
 * CIBS L421-7-2 : ancienneté en mois ARRONDIE À L'UNITÉ SUPÉRIEURE.
 * Pas de barème approximatif ni de téléchargement avec repli silencieux.
 */
export const FR_VERIFIED_ON = '2026-10-17';
export const FR_VALID_FROM = '2026-04-01';
export const FR_VALID_UNTIL = '2026-12-31';
export const FR_REGION_DATA: Record<string, { rate: number; departments: string[] }> = {
  'Auvergne‑Rhône‑Alpes': { rate: 43, departments: ['01','03','07','15','26','38','42','43','63','69','73','74'] },
  'Bourgogne‑Franche‑Comté': { rate: 60, departments: ['21','25','39','58','70','71','89','90'] },
  'Bretagne': { rate: 60, departments: ['22','29','35','56'] },
  'Centre‑Val de Loire': { rate: 60, departments: ['18','28','36','37','41','45'] },
  'Corse': { rate: 53, departments: ['2A','2B'] },
  'Grand Est': { rate: 60, departments: ['08','10','51','52','54','55','57','67','68','88'] },
  'Hauts‑de‑France': { rate: 43, departments: ['02','59','60','62','80'] },
  'Île‑de‑France': { rate: 68.95, departments: ['75','77','78','91','92','93','94','95'] },
  'Normandie': { rate: 60, departments: ['14','27','50','61','76'] },
  'Nouvelle‑Aquitaine': { rate: 58, departments: ['16','17','19','23','24','33','40','47','64','79','86','87'] },
  'Occitanie': { rate: 59.5, departments: ['09','11','12','30','31','32','34','46','48','65','66','81','82'] },
  'Pays de la Loire': { rate: 51, departments: ['44','49','53','72','85'] },
  'Provence‑Alpes‑Côte d’Azur': { rate: 60, departments: ['04','05','06','13','83','84'] },
  'Guadeloupe': { rate: 41, departments: ['971'] },
  'Martinique': { rate: 53, departments: ['972'] },
  'Guyane': { rate: 42.5, departments: ['973'] },
  'La Réunion': { rate: 60, departments: ['974'] },
  'Mayotte': { rate: 30, departments: ['976'] },
};

// Une entrée PAR GRAMME, depuis le seuil. Les trois barèmes 2021–2023
// partagent la même suite, décalée, et un plafond différent.
const CLASSIC = [
  50,75,100,125,150,170,190,210,230,240,260,280,310,330,360,400,450,540,650,740,
  818,898,983,1074,1172,1276,1386,1504,1629,1761,1901,2049,2205,2370,2544,2726,
  2918,3119,3331,3552,3784,4026,4279,4543,4818,5105,5404,5715,6039,6375,6724,
  7086,7462,7851,8254,8671,9103,9550,10011,10488,10980,11488,12012,12552,13109,
  13682,14273,14881,15506,16149,16810,17490,18188,18905,19641,20396,21171,21966,
  22781,23616,24472,25349,26247,27166,28107,29070,30056,31063,32094,33147,34224,
  35324,36447,37595,38767,39964,41185,42431,43703,45000,46323,47672,49047,
];
const MODERN = [
  ...CLASSIC.slice(0,48),6126,6537,7248,7959,8770,9681,10692,11803,13014,14325,
  15736,17247,18858,20569,22380,24291,26302,28413,30624,32935,35346,37857,
  40468,43179,45990,48901,51912,55023,58134,61245,64356,67467,70578,73689,76800,79911,
];
export function frenchSchedule(firstRegistration: string) {
  const year = Number(firstRegistration.slice(0,4));
  if (year < 2021 || year > 2026) return null;
  if (year <= 2023) return { year, threshold: 133 - (year - 2021) * 5, cap: (year - 2018) * 10000, amounts: CLASSIC };
  // Le barème 2024 est resté applicable jusqu'au 28 février 2025 inclus.
  const scheduleYear = firstRegistration < '2025-03-01' ? 2024 : year;
  return { year: scheduleYear, threshold: 118 - (scheduleYear - 2024) * 5, cap: (scheduleYear - 2018) * 10000, amounts: MODERN };
}

export function frenchCo2Tax(co2: number, firstRegistration: string): number {
  const schedule = frenchSchedule(firstRegistration);
  if (!schedule) throw new Error('Barème historique non couvert.');
  const index = Math.round(co2) - schedule.threshold;
  if (schedule.year === 2024 && Math.round(co2) >= 194) return 60000;
  return index < 0 ? 0 : Math.min(schedule.amounts[index] ?? schedule.cap, schedule.cap);
}

export function frenchWeightTax(weight: number, year: number): number {
  if (year < 2022) return 0;
  const threshold = year >= 2026 ? 1500 : year >= 2024 ? 1600 : 1800;
  if (year <= 2023) return Math.max(0, Math.round(weight) - threshold + 1) * 10;
  const starts = [threshold, threshold + 200, threshold + 300, threshold + 400, threshold + 500];
  return starts.reduce((sum, start, i) => {
    const end = starts[i + 1] ?? Infinity;
    return sum + Math.max(0, Math.min(Math.round(weight) + 1, end) - start) * (10 + i * 5);
  }, 0);
}

const DECOTE = [[3,3],[6,6],[9,9],[12,12],[18,16],[24,20],[36,28],[48,33],[60,38],
  [72,43],[84,48],[96,53],[108,58],[120,64],[132,70],[144,76],[156,82],[168,88],[180,94],[Infinity,100]];

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value ? date : null;
}

/** Anniversaires calendaires, fin de mois bornée, puis mois commencé arrondi au supérieur. */
export function frenchAgeMonths(first: string, registration: string): number {
  const a = parseDate(first), b = parseDate(registration);
  if (!a || !b || b < a) throw new Error('Dates d’immatriculation invalides.');
  const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  const lastDay = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth()+1,0)).getUTCDate();
  const anniversary = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), Math.min(a.getUTCDate(), lastDay)));
  return months + (b > anniversary ? 1 : 0);
}
export function frenchDepreciation(months: number): number {
  return months <= 0 ? 0 : DECOTE.find(([limit]) => months <= limit)![1];
}

export type FrenchMotor = 'Thermique' | 'Hybride non rechargeable' | 'Hybride rechargeable (PHEV)' | 'Électrique/Hydrogène' | 'Flex‑fuel E85';
export type FrenchInput = {
  firstRegistration: string; registration: string; region: string; cv: number; co2: number;
  weightKg: number; motor: FrenchMotor; phevLongRange: boolean;
  familyChildren: number; disabled: boolean;
  co2Standard: 'WLTP' | 'NEDC' | 'non-UE';
};
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calculateFrenchRegistration(input: FrenchInput) {
  const { firstRegistration: first, registration, region, cv, co2, weightKg, motor } = input;
  const errors: string[] = [];
  if (!parseDate(first) || !parseDate(registration) || first > registration) errors.push('Renseignez des dates valides : la première immatriculation ne peut pas suivre l’immatriculation en France.');
  if (registration < FR_VALID_FROM || registration > FR_VALID_UNTIL) errors.push('Tarifs régionaux couverts du 01/04/2026 au 31/12/2026 uniquement. Consultez le simulateur officiel pour une autre période.');
  if (!FR_REGION_DATA[region]) errors.push('Sélectionnez une région.');
  if (![cv,co2,weightKg,input.familyChildren].every(Number.isFinite) || !Number.isInteger(cv) || cv < 1 || co2 < 0 || weightKg <= 0 || !Number.isInteger(input.familyChildren) || input.familyChildren < 0 || (input.familyChildren > 0 && input.familyChildren < 3)) errors.push('Vérifiez les CV (entier ≥ 1), le CO₂ (≥ 0), la masse (> 0) et le nombre d’enfants (0 ou entier ≥ 3).');
  const exempt = motor === 'Électrique/Hydrogène' || input.disabled || first < '2015-01-01';
  if (input.co2Standard !== 'WLTP' && !exempt) errors.push('Cette estimation couvre uniquement les voitures réceptionnées UE avec des émissions WLTP. Pour NEDC ou sans réception UE, utilisez le simulateur officiel.');
  const schedule = frenchSchedule(first);
  if (!schedule && !exempt) errors.push('Historique WLTP couvert de 2021 à 2026. Pour 2015–2020 ou une valeur NEDC, utilisez le simulateur officiel : aucun barème récent ne sera substitué.');
  if (errors.length) return { ok: false as const, errors };
  const months = frenchAgeMonths(first, registration);
  const depreciation = frenchDepreciation(months);
  const factor = 1 - depreciation / 100;
  const year = Number(first.slice(0,4));
  const cleanDiscount = motor === 'Électrique/Hydrogène' && region === 'Hauts‑de‑France' ? 0.5 : 1;
  const tenthAnniversary = `${year + 10}${first.slice(4)}`;
  const regional = Math.round(cv * FR_REGION_DATA[region].rate * cleanDiscount * (registration > tenthAnniversary ? 0.5 : 1));
  const fixed = 13.76;
  function malus(children: number) {
    if (exempt) return { co2: 0, weight: 0 };
    const emissions = Math.max(0, Math.round(co2 * (motor === 'Flex‑fuel E85' && co2 <= 250 ? 0.6 : 1)) - children * 20);
    const co2Base = frenchCo2Tax(emissions, first);
    const phev = motor === 'Hybride rechargeable (PHEV)' && input.phevLongRange;
    const hybridAllowance = year >= 2024 && (motor === 'Hybride non rechargeable' || (motor === 'Hybride rechargeable (PHEV)' && !phev)) ? 100 : 0;
    const phevAllowance = phev && year >= 2025 ? Math.min(200, weightKg * 0.15) : 0;
    const weightBase = phev && year < 2025 ? 0 : frenchWeightTax(Math.max(0, weightKg - children * 200 - hybridAllowance - phevAllowance), year);
    const cap = schedule!.cap;
    return { co2: cents(co2Base * factor), weight: cents(Math.min(weightBase, Math.max(0, cap - co2Base)) * factor) };
  }
  const upfront = malus(0);
  const reduced = malus(input.familyChildren);
  return {
    ok: true as const, errors: [], regional, fixed, months, depreciation,
    scheduleYear: schedule?.year ?? null, co2: upfront.co2, weight: upfront.weight,
    refund: cents(upfront.co2 + upfront.weight - reduced.co2 - reduced.weight),
    total: cents(regional + fixed + upfront.co2 + upfront.weight),
    afterRefund: cents(regional + fixed + reduced.co2 + reduced.weight),
  };
}
