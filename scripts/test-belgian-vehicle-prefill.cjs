// Run: node scripts/test-belgian-vehicle-prefill.cjs
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const code = ts.transpileModule(readFileSync('src/lib/belgian-vehicle-prefill.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
}).outputText;
const exported = {};
new Function('exports', code)(exported);
const prefill = exported.getBelgianVehiclePrefill;

test('Stockcoach hybrid: fuel and WLTP known, Belgian document data missing', () => {
  const result = prefill({ fuel: 'Hybride rechargeable essence', details: { CO2: '33 g/km WLTP' } });
  assert.equal(result.fuel, 'hybride-essence');
  assert.equal(result.co2, '33');
  assert.equal(result.co2Standard, 'WLTP');
  for (const key of ['kw', 'fiscalHp', 'mma', 'firstRegistration', 'walloonHybridCo2']) {
    assert.equal(result[key], undefined, key);
  }
});

test('Never infer Belgian fiscal HP or F1 from French HP, cc or kerb weight', () => {
  const result = prefill({
    fuel: 'Essence', year: 2026,
    fiscalHp: 7, weightKg: 1500,
    details: { 'CV fiscaux': '7 CV', 'Cylindrée': '1998 cm3', Poids: '1 500 kg à vide / PTAC 2 100 kg', '1re immatriculation': '02/2026' },
  });
  for (const key of ['fiscalHp', 'mma', 'firstRegistration']) assert.equal(result[key], undefined);
});

test('Reuse explicit document values and complete dates', () => {
  const result = prefill({ fuel: 'Diesel', details: {
    Puissance: '150 ch (110 kW)', 'CV fiscaux belges': '11 CV', 'MMA F1': 2100,
    'Norme Euro': 'Euro 6d-temp', '1re immatriculation': '21/04/2009', CO2: '128 g/km NEDC',
  } });
  assert.equal(result.kw, '110');
  assert.equal(result.fiscalHp, '11');
  assert.equal(result.mma, '2100');
  assert.equal(result.euro, '6');
  assert.equal(result.firstRegistration, '2009-04-21');
  assert.equal(result.co2Standard, 'NEDC');
});

test('Hybrid total power is not thermal P2; simple CO2 is separate from weighted CO2', () => {
  const vehicle = { fuel: 'Plug-in Hybrid Gasoline', details: {
    Puissance: '212 ch (156 kW)', CO2: '33 g/km WLTP', 'CO2 combiné simple': '136 g/km WLTP',
  } };
  assert.equal(prefill(vehicle).kw, undefined);
  assert.equal(prefill(vehicle).walloonHybridCo2, '136');
  assert.equal(prefill(vehicle).co2, '33');
  vehicle.details['Puissance thermique'] = '110 kW';
  assert.equal(prefill(vehicle).kw, '110');
});

test('Reject ambiguous fuels, ranges, missing CO2 standard and invalid dates', () => {
  for (const fuel of ['Hybride rechargeable', 'Mild Hybrid', 'Hybride FHEV', 'LPG', '']) {
    assert.equal(prefill({ fuel }).fuel, undefined);
  }
  for (const value of ['~128 g/km WLTP', '120 à 128 g/km WLTP', '54 g/km (mixte)', '33 g/km pondéré WLTP']) {
    assert.equal(prefill({ details: { CO2: value } }).co2, undefined);
  }
  for (const value of ['2026', '02/2026', '31/02/2026', '2026-02-31']) {
    assert.equal(prefill({ details: { '1re immatriculation': value } }).firstRegistration, undefined);
  }
  assert.equal(prefill({ fuel: 'Hybride rechargeable', details: { Puissance: '212 ch (156 kW)' } }).kw, undefined);
});

test('Electric power is reusable, missing data stays empty and decimals are preserved', () => {
  assert.equal(prefill({ fuel: 'Électrique', details: { Puissance: '156 ch (116 kW)' } }).kw, '116');
  assert.equal(prefill({ details: { 'Puissance P2': '110,5', CO2: '128,5 g/km WLTP' } }).kw, '110.5');
  assert.equal(prefill({ details: { CO2: '128,5 g/km WLTP' } }).co2, '128.5');
  for (const value of Object.values(prefill({}))) assert.equal(value, undefined);
});
