// Run: node scripts/test-belgian-registration.cjs
// Uses the project's existing TypeScript compiler; no extra test dependency.
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const code = ts.transpileModule(readFileSync('src/lib/belgian-registration.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
}).outputText;
const exported = {};
new Function('exports', code)(exported);
const calculate = exported.calculateBelgianRegistration;
const base = {
  region: 'Wallonie', fuel: 'essence', kw: 100, fiscalHp: 11, co2: 136,
  co2Standard: 'WLTP', mma: 1838, euro: 6, particleFilter: false,
  firstRegistration: '2026-10-08', registration: '2026-10-08',
  familyReduction: 'none', additionalCosts: 0,
};
const calc = (changes = {}) => calculate({ ...base, ...changes });
function valid(result) {
  assert.deepEqual(result.errors, []);
  for (const key of ['registrationTax', 'annualTax', 'initialCost', 'firstYearCost']) {
    assert.ok(Number.isFinite(result[key]) && result[key] >= 0, key);
  }
  return result;
}

test('Wallonia WLTP reference: base times unit emissions and mass factors', () => {
  const r = valid(calc());
  assert.equal(r.registrationTax, 515.20);
  assert.equal(r.annualTax, 561);
  assert.equal(r.firstYearCost, 1076.20);
});
test('Wallonia NEDC uses denominator 115', () => {
  assert.equal(valid(calc({ co2Standard: 'NEDC', co2: 115 })).registrationTax, 515.20);
});
test('Wallonia hybrids have 0.8 energy factor, not an exemption', () => {
  assert.equal(valid(calc({ fuel: 'hybride-essence' })).registrationTax, 412.16);
});
test('Wallonia age discount at 5 years is 55%, not 50%', () => {
  assert.equal(valid(calc({ firstRegistration: '2021-10-08' })).registrationTax, 283.36);
});
test('Wallonia 15 years uses fixed base 61.50', () => {
  assert.equal(valid(calc({ firstRegistration: '2011-10-08', kw: 200 })).registrationTax, 61.50);
});
test('Wallonia electric 100 kW reaches tax floor, annual flat rate', () => {
  const r = valid(calc({ fuel: 'electrique', fiscalHp: NaN, co2: NaN }));
  assert.equal(r.registrationTax, 50);
  assert.equal(r.annualTax, 107.18);
});
test('Wallonia electric energy factors at power boundaries', () => {
  const expected = [[120, 50], [121, 257.91], [155, 257.91], [156, 928.67], [249, 928.67], [250, 1341.41]];
  for (const [kw, amount] of expected) {
    assert.equal(valid(calc({ fuel: 'electrique', kw })).registrationTax, amount, `kW ${kw}`);
  }
});
test('Wallonia non-cumulative family reduction and floor', () => {
  const common = { mma: 2000, familyReduction: 'large' };
  const noReduction = valid(calc({ mma: 2000 })).registrationTax;
  assert.equal(valid(calc(common)).registrationTax, Math.round((noReduction - 250) * 100) / 100);
  assert.equal(valid(calc({ ...common, kw: 60 })).registrationTax, 50);
});
test('Family MMA constraints are validated', () => {
  assert.ok(calc({ familyReduction: 'large', mma: 1800 }).errors.length);
  assert.ok(calc({ familyReduction: 'large', mma: 2750 }).errors.length);
  assert.ok(calc({ familyReduction: 'single', mma: 2750 }).errors.length);
  assert.equal(valid(calc({ familyReduction: 'single', mma: 1800 })).registrationTax, 254.55);
});
test('Wallonia maximum prevents unlimited tax', () => {
  assert.equal(valid(calc({ kw: 500, co2: 500, mma: 3500 })).registrationTax, 9000);
});
test('Brussels chooses the higher kW/CV bracket', () => {
  assert.equal(valid(calc({ region: 'Bruxelles', kw: 70, fiscalHp: 15 })).registrationTax, 1589.14);
  assert.equal(valid(calc({ region: 'Bruxelles', kw: 156, fiscalHp: 4 })).registrationTax, 6357.85);
});
test('Brussels 5-year age coefficient follows official table 55%', () => {
  assert.equal(valid(calc({ region: 'Bruxelles', firstRegistration: '2021-10-08' })).registrationTax, 349.19);
});
test('Brussels 15-year tax floor', () => {
  assert.equal(valid(calc({ region: 'Bruxelles', kw: 200, firstRegistration: '2011-10-08' })).registrationTax, 78.88);
});
test('Brussels electric needs no CV/kW/CO2 data', () => {
  const r = valid(calc({ region: 'Bruxelles', fuel: 'electrique', kw: NaN, fiscalHp: NaN, co2: NaN }));
  assert.equal(r.registrationTax, 78.88);
  assert.equal(r.annualTax, 107.18);
});
test('Brussels annual high-CV table uses published rounding', () => {
  assert.equal(valid(calc({ region: 'Bruxelles', fiscalHp: 22 })).annualTax, 3040.88);
});
test('Flanders WLTP BIV and green annual tax', () => {
  const r = valid(calc({ region: 'Flandre', co2: 149 }));
  const expected = Math.round((((149 * 1.245 / 246) ** 6 * 4500) + 28.54) * 100) / 100;
  assert.equal(r.registrationTax, expected);
  assert.equal(r.annualTax, 476.96); // 510.12 × (1 − 0.15) × 1.1
});
test('Flanders NEDC technological correction for pre-2021', () => {
  const r = valid(calc({ region: 'Flandre', firstRegistration: '2020-10-08', co2Standard: 'NEDC', co2: 122 }));
  const expected = Math.round((((122 + 63) / 246) ** 6 * 4500 + 28.54) * .4 * 100) / 100;
  assert.equal(r.registrationTax, expected);
  assert.equal(r.annualTax, 476.96);
});
test('Flanders age correction stops at 10%, even at 15 years', () => {
  const r = valid(calc({ region: 'Flandre', firstRegistration: '2011-10-08', co2Standard: 'NEDC', co2: 250 }));
  const expected = Math.round((((250 + 63) / 246) ** 6 * 4500 + 28.54) * .1 * 100) / 100;
  assert.equal(r.registrationTax, expected);
});
test('Flanders electric: new 2026 registration is not tax exempt', () => {
  const r = valid(calc({ region: 'Flandre', fuel: 'electrique', firstRegistration: '2023-05-01', kw: NaN, fiscalHp: NaN, co2: NaN }));
  assert.equal(r.registrationTax, 61.50);
  assert.equal(r.annualTax, 107.16);
});
test('Flanders diesel differs from petrol and particle filter is accounted for', () => {
  const petrol = valid(calc({ region: 'Flandre' }));
  const diesel = valid(calc({ region: 'Flandre', fuel: 'diesel' }));
  assert.ok(diesel.registrationTax > petrol.registrationTax);
  assert.ok(diesel.annualTax > petrol.annualTax);
  const noFilter = valid(calc({ region: 'Flandre', fuel: 'diesel', euro: 3 }));
  const filter = valid(calc({ region: 'Flandre', fuel: 'diesel', euro: 3, particleFilter: true }));
  assert.ok(filter.registrationTax < noFilter.registrationTax);
  assert.ok(filter.annualTax < noFilter.annualTax);
});
test('Flanders minima and maximum', () => {
  const r = valid(calc({ region: 'Flandre', fiscalHp: 4, co2: 1 }));
  assert.equal(r.registrationTax, 58.16);
  assert.equal(r.annualTax, 60.94);
  assert.equal(valid(calc({ region: 'Flandre', co2: 1000 })).registrationTax, 14539.31);
});
test('Flanders 2027 q follows registration year within same indexed period', () => {
  const r = valid(calc({ region: 'Flandre', registration: '2027-01-01' }));
  const expected = Math.round((((136 * 1.28 / 246) ** 6 * 4500) + 28.54) * 100) / 100;
  assert.equal(r.registrationTax, expected);
});
test('Manual fees included once; annual tax separately disclosed', () => {
  const r = valid(calc({ additionalCosts: 130 }));
  assert.equal(r.initialCost, 645.20);
  assert.equal(r.firstYearCost, 1206.20);
});
test('Empty, negative, non-finite and fractional-CV values never produce a quote', () => {
  for (const changes of [{ kw: NaN }, { kw: Infinity }, { co2: -1 }, { fiscalHp: 7.5 }, { additionalCosts: -1 }, { mma: NaN }]) {
    const r = calc(changes);
    assert.ok(r.errors.length, JSON.stringify(changes));
    assert.equal(r.firstYearCost, 0);
  }
});
test('Impossible, missing, inverted and outside-period dates rejected', () => {
  for (const changes of [{ firstRegistration: '' }, { firstRegistration: '2026-02-30' }, { firstRegistration: '2027-01-01' }, { registration: '2026-06-30' }, { registration: '2027-07-01' }]) {
    assert.ok(calc(changes).errors.length);
  }
});
test('Euro and CO2-standard validation prevents wrong Flemish formula', () => {
  assert.ok(calc({ region: 'Flandre', euro: 7 }).errors.length);
  assert.ok(calc({ region: 'Flandre', co2Standard: 'NEDC' }).errors.length);
});
test('Oldtimers and unverified Brussels hydrogen regime explicitly blocked', () => {
  assert.ok(calc({ firstRegistration: '1990-01-01' }).errors.length);
  assert.ok(calc({ region: 'Bruxelles', fuel: 'hydrogene' }).errors.length);
});
