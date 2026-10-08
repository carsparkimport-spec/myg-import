/**
 * Passenger cars registered by individuals, outside leasing and special exemptions.
 * Rates valid 2026-07-01 through 2027-06-30; checked 2026-10-08.
 * Primary sources below take precedence over third-party calculators.
 */
export type BelgianRegion = 'Wallonie' | 'Flandre' | 'Bruxelles';
export type BelgianFuel = 'essence' | 'diesel' | 'hybride-essence' | 'hybride-diesel' | 'electrique' | 'hydrogene';
export interface BelgianInput {
  region: BelgianRegion;
  fuel: BelgianFuel;
  kw: number;
  fiscalHp: number;
  co2: number;
  co2Standard: 'WLTP' | 'NEDC';
  mma: number;
  euro: number;
  particleFilter: boolean;
  firstRegistration: string;
  registration: string;
  familyReduction: 'none' | 'large' | 'single';
  additionalCosts: number;
}
export interface BelgianResult {
  errors: string[];
  registrationTax: number;
  annualTax: number;
  initialCost: number;
  firstYearCost: number;
  reduction: number;
  age: number;
  explanation: string;
}
export const BELGIAN_SOURCES = {
  Wallonie: [
    { label: 'SPW Finances — calcul de la TMC', url: 'https://finances.wallonie.be/home/fiscalite/fiscalite-des-vehicules/tableaux-des-baremes/taxe-de-mise-en-circulation.html' },
    { label: 'SPW Finances — taxe annuelle', url: 'https://finances.wallonie.be/files/bar%C3%A8mes%20taxes%20v%C3%A9hicules/baremes_taxe_de_circulation.pdf' },
    { label: 'SPW Finances — véhicule électrique', url: 'https://finances.wallonie.be/home/fiscalite/fiscalite-des-vehicules/vehicule-electrique.html' },
    { label: 'Conditions des réductions familiales', url: 'https://finances.wallonie.be/home/fiscalite/fiscalite-des-vehicules/tableaux-des-baremes/reductions-TMC.html' },
  ],
  Bruxelles: [
    { label: 'Bruxelles Fiscalité — tarifs et calculs', url: 'https://fisc.brussels/mytax/fr/contact#road-tax' },
  ],
  Flandre: [
    { label: 'Vlaanderen — BIV et taxe annuelle', url: 'https://www.vlaanderen.be/belastingen-en-begroting/vlaamse-belastingen/verkeersbelastingen/verkeersbelastingen-voor-personenwagens' },
    { label: 'Vlaanderen — électrique et hydrogène', url: 'https://www.vlaanderen.be/belastingen-en-begroting/vlaamse-belastingen/verkeersbelastingen/voertuigen-volledig-op-elektriciteit-of-waterstof' },
    { label: 'Vlaanderen — minimum annuel', url: 'https://www.vlaanderen.be/belastingen-en-begroting/vlaamse-belastingen/verkeersbelastingen/jaarlijkse-verkeersbelasting/berekening-van-de-jaarlijkse-verkeersbelasting/minimumbelasting' },
    { label: 'Simulateur officiel flamand', url: 'https://belastingen.fenb.be/ui/public/simulaties/vkb' },
  ],
};
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const KW_LIMITS = [70, 85, 100, 110, 120, 155, Infinity];
const HP_LIMITS = [8, 10, 11, 14, 15, 17, Infinity];
const WALLON_BASE = [64.01, 128.02, 515.20, 902.37, 1289.55, 2579.10, 5159.25];
const BRUSSELS_BASE = [78.88, 157.76, 634.89, 1112.01, 1589.14, 3178.28, 6357.85];
const CLASSIC_AGE = [1, .9, .8, .7, .6, .55, .5, .45, .4, .35, .3, .25, .2, .15, .1];
const ANNUAL_CLASSIC = [107.18, 134.11, 193.91, 253.31, 313.24, 373.16, 432.30, 561, 689.70, 818.14, 946.84, 1075.54, 1408.70, 1742.14, 2075.57, 2408.34, 2741.77];
const ANNUAL_FLEMISH = [97.44, 121.92, 176.28, 230.28, 284.76, 339.12, 393, 510.12, 627, 743.76, 860.88, 977.76, 1280.76, 1584, 1887.12, 2189.52, 2492.64];
// Published Brussels table avoids cumulative rounding beyond 20 CV.
const BRUSSELS_HIGH_HP = [2891.33, 3040.88, 3190.44, 3340, 3489.55, 3639.11, 3788.66, 3938.22, 4087.78, 4237.33, 4386.89, 4536.44, 4686, 4835.56, 4985.11, 5134.67, 5284.22, 5433.78, 5583.34, 5732.89, 5882.45, 6032, 6181.56, 6331.12, 6480.67, 6630.23, 6779.78, 6929.34, 7078.90, 7228.45];

function dateParts(value: string): number[] | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? [y, m, d] : null;
}

export function calculateBelgianRegistration(i: BelgianInput): BelgianResult {
  const errors: string[] = [];
  const electric = i.fuel === 'electrique' || i.fuel === 'hydrogene';
  const diesel = i.fuel === 'diesel' || i.fuel === 'hybride-diesel';
  const hybrid = i.fuel.startsWith('hybride');
  const first = dateParts(i.firstRegistration);
  const registration = dateParts(i.registration);
  if (i.region === 'Bruxelles' && i.fuel === 'hydrogene') errors.push('Le régime hydrogène à Bruxelles doit être confirmé par Bruxelles Fiscalité : aucun montant automatique n’est proposé.');
  if (!first) errors.push('Renseignez une date de première mise en circulation valide (ou la date prévue pour un véhicule neuf).');
  if (!registration || i.registration < '2026-07-01' || i.registration > '2027-06-30') errors.push('Les barèmes disponibles couvrent les immatriculations du 01/07/2026 au 30/06/2027.');
  if (first && registration && i.firstRegistration > i.registration) errors.push('La première mise en circulation ne peut pas être postérieure à l’immatriculation en Belgique.');
  const requireNumber = (n: number, min: number, max: number, label: string, integer = false) => {
    if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) errors.push(`Vérifiez ${label} (${min} à ${max}${integer ? ', nombre entier' : ''}).`);
  };
  if (!electric || i.region === 'Wallonie') requireNumber(i.kw, 1, 2000, 'la puissance en kW');
  if (!electric) requireNumber(i.fiscalHp, 1, 50, 'les chevaux fiscaux belges', true);
  if (!electric && i.region !== 'Bruxelles') requireNumber(i.co2, 1, 1000, 'les émissions CO₂ en g/km');
  if (i.region === 'Wallonie') requireNumber(i.mma, 500, 10000, 'la masse maximale autorisée en kg');
  if (!electric && i.region === 'Flandre') {
    requireNumber(i.euro, 0, 6, 'la norme Euro', true);
    if (first && i.co2Standard !== (first[0] >= 2021 ? 'WLTP' : 'NEDC')) errors.push('En Flandre, utilisez WLTP si la première mise en circulation est en 2021 ou après, et NEDC avant 2021.');
  }
  requireNumber(i.additionalCosts, 0, 100000, 'les frais complémentaires');
  let age = 0;
  if (first && registration) {
    // Flemish BIV uses complete months from the month of first registration.
    const months = (registration[0] - first[0]) * 12 + registration[1] - first[1];
    age = Math.max(0, Math.floor((months - (i.region !== 'Flandre' && registration[2] < first[2] ? 1 : 0)) / 12));
    if (age >= 30) errors.push('Les véhicules ancêtres relèvent d’un régime spécifique : consultez l’administration régionale.');
  }
  if (i.region === 'Wallonie' && i.familyReduction !== 'none') {
    if (i.familyReduction === 'large' && (i.mma < 1839 || i.mma > 2749)) errors.push('La réduction famille nombreuse exige une MMA comprise entre 1 839 et 2 749 kg.');
    if (i.familyReduction === 'single' && i.mma >= 2750) errors.push('La réduction famille monoparentale exige une MMA inférieure à 2 750 kg.');
  }
  const result: BelgianResult = { errors, registrationTax: 0, annualTax: 0, initialCost: 0, firstYearCost: 0, reduction: 0, age, explanation: '' };
  if (errors.length) return result;
  const kwBand = KW_LIMITS.findIndex(limit => i.kw <= limit);
  const hpBand = HP_LIMITS.findIndex(limit => i.fiscalHp <= limit);
  const annualIndex = clamp(i.fiscalHp, 4, 20) - 4;
  if (i.region === 'Wallonie') {
    const mb = age >= 15 ? 61.50 : Math.max(61.50, WALLON_BASE[kwBand] * CLASSIC_AGE[age]);
    const energy = electric ? (i.kw <= 120 ? .01 : i.kw <= 155 ? .10 : i.kw < 250 ? .18 : .26) : hybrid ? .8 : 1;
    const emissions = electric ? 1 : i.co2 / (i.co2Standard === 'WLTP' ? 136 : 115);
    const raw = mb * emissions * (i.mma / 1838) * energy;
    const reduction = i.familyReduction === 'none' ? 0 : 250;
    result.registrationTax = round(clamp(raw - reduction, 50, 9000));
    result.reduction = round(clamp(raw, 50, 9000) - result.registrationTax);
    result.annualTax = electric ? 107.18 : round(ANNUAL_CLASSIC[annualIndex] + Math.max(0, i.fiscalHp - 20) * 149.56);
    result.explanation = `TMC : montant de base après décote × CO₂/${i.co2Standard === 'WLTP' ? 136 : 115} × MMA/1 838 × coefficient énergie (${energy}). Pour l’électrique/hydrogène, le facteur CO₂ vaut 1. Plancher 50 €, plafond 9 000 €.`;
  } else if (i.region === 'Bruxelles') {
    const base = BRUSSELS_BASE[Math.max(kwBand, hpBand)];
    result.registrationTax = electric ? 78.88 : round(age >= 15 ? 78.88 : Math.max(78.88, base * CLASSIC_AGE[age]));
    result.annualTax = electric ? 107.18 : i.fiscalHp > 20 ? BRUSSELS_HIGH_HP[i.fiscalHp - 21] : ANNUAL_CLASSIC[annualIndex];
    result.explanation = 'TMC : barème le plus élevé entre kW et CV belges, avec décote selon l’âge (minimum 78,88 €). Pour les hybrides, puissance du moteur thermique uniquement. Taxe annuelle selon les CV belges.';
  } else {
    if (electric) {
      result.registrationTax = 61.50;
      result.annualTax = 107.16;
      result.explanation = 'Nouvelle immatriculation en Flandre depuis 2026 : BIV forfaitaire 61,50 € et taxe annuelle 107,16 € selon le tarif publié. L’exonération des anciennes immatriculations ne s’applique pas automatiquement à un nouvel import.';
    } else {
      const modern = first![0] >= 2021;
      const cDiesel = [3965.46, 1163.40, 862.26, 683.30, 646.88, 636.20, modern ? 628.29 : 628.89];
      const cPetrol = [1577.21, 705.35, 210.92, modern ? 132.21 : 132.31, 31.76, 28.54, 28.54];
      let c = (diesel ? cDiesel : cPetrol)[i.euro];
      if (diesel && i.particleFilter && i.euro === 3) c = 646.88;
      if (diesel && i.particleFilter && i.euro === 4) c = 636.20;
      const year = registration![0];
      const emissions = modern ? i.co2 * (1.07 + .035 * (year - 2021)) : i.co2 + 4.5 * (year - 2012);
      const lc = Math.max(.1, 1 - .1 * age);
      result.registrationTax = round(clamp(((emissions / 246) ** 6 * 4500 + c) * lc, 58.16, 14539.31));
      const base = ANNUAL_FLEMISH[annualIndex] + Math.max(0, i.fiscalHp - 20) * 135.84;
      const co2Adjustment = .003 * (clamp(i.co2, 24, 500) - (modern ? 149 : 122));
      const euroDiesel = [.5, .4, .35, .3, .25, .175, .15];
      const euroPetrol = [.3, .1, .05, 0, -.125, -.15, -.15];
      let euroAdjustment = (diesel ? euroDiesel : euroPetrol)[i.euro];
      if (diesel && i.particleFilter && i.euro === 3) euroAdjustment = .25;
      if (diesel && i.particleFilter && i.euro === 4) euroAdjustment = .175;
      result.annualTax = round(Math.max(60.94, base * (1 + co2Adjustment + euroAdjustment) * 1.1));
      result.explanation = `BIV : formule environnementale ${modern ? 'WLTP' : 'NEDC'}, norme Euro et décote d’âge (${round(lc * 100)} %). Plancher 58,16 €, plafond 14 539,31 €. Taxe annuelle : CV ajustés selon CO₂, carburant et Euro, avec 10 % communaux inclus.`;
    }
  }
  result.initialCost = round(result.registrationTax + i.additionalCosts);
  result.firstYearCost = round(result.initialCost + result.annualTax);
  return result;
}
