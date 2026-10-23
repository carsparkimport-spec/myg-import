// Run: node scripts/test-french-registration.cjs
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const code = ts.transpileModule(readFileSync('src/lib/french-registration.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
}).outputText;
const lib = {};
new Function('exports', code)(lib);
const base = {
  firstRegistration: '2026-10-17', registration: '2026-10-17',
  region: 'Île‑de‑France', cv: 7, co2: 135, weightKg: 1500, motor: 'Thermique',
  phevLongRange: false, familyChildren: 0, disabled: false, co2Standard: 'WLTP',
};
const calc = (changes = {}) => lib.calculateFrenchRegistration({ ...base, ...changes });
const valid = result => {
  assert.equal(result.ok, true, JSON.stringify(result));
  for (const key of ['regional','fixed','co2','weight','refund','total','afterRefund']) {
    assert.ok(Number.isFinite(result[key]) && result[key] >= 0, key);
  }
  return result;
};
test('2026 default: official per-gram CO2, inclusive mass threshold, regional rounding', () => {
  const r = valid(calc());
  assert.equal(r.regional, 483);
  assert.equal(r.fixed, 13.76);
  assert.equal(r.co2, 1504);
  assert.equal(r.weight, 10);
  assert.equal(r.total, 2010.76);
});
for (const [date, threshold, last, lastAmount, capAt, cap] of [
  ['2021-01-01',133,218,29070,219,30000],
  ['2022-01-01',128,223,39964,224,40000],
  ['2023-01-01',123,225,49047,226,50000],
  ['2024-01-01',118,193,55023,194,60000],
  ['2025-02-28',118,193,55023,194,60000],
  ['2025-03-01',113,192,67467,193,70000],
  ['2026-01-01',108,191,79911,192,80000],
]) {
  test(`CO2 ${date}: both ends, successive grams and cap`, () => {
    assert.equal(lib.frenchCo2Tax(threshold-1,date),0);
    assert.equal(lib.frenchCo2Tax(threshold,date),50);
    assert.equal(lib.frenchCo2Tax(threshold+1,date),75);
    assert.equal(lib.frenchCo2Tax(last,date),lastAmount);
    assert.equal(lib.frenchCo2Tax(capAt,date),cap);
    assert.equal(lib.frenchCo2Tax(999,date),cap);
  });
}
test('2025 transition uses exact first registration, not import year', () => {
  assert.equal(valid(calc({ firstRegistration:'2025-02-28' })).scheduleYear,2024);
  assert.equal(valid(calc({ firstRegistration:'2025-03-01' })).scheduleYear,2025);
  assert.equal(lib.frenchCo2Tax(154,'2025-03-01'),4026);
});
for (const [year, cases] of [
  [2026, [[1499,0],[1500,10],[1699,2000],[1700,2015],[1799,3500],[1800,3520],[1899,5500],[1900,5525],[1999,8000],[2000,8030],[1950,6775]]],
  [2025, [[1599,0],[1600,10],[1799,2000],[1800,2015],[1899,3500],[1900,3520],[1999,5500],[2000,5525],[2099,8000],[2100,8030],[1950,4520]]],
  [2024, [[1599,0],[1600,10],[1950,4520]]],
  [2023, [[1799,0],[1800,10],[1801,20]]],
  [2022, [[1799,0],[1800,10]]],
  [2021, [[3000,0]]],
]) {
  test(`Mass ${year}: inclusive thresholds and all progressive bands`, () => {
    for (const [kg, euros] of cases) assert.equal(lib.frenchWeightTax(kg,year),euros,`${kg} kg`);
  });
}
test('Every age band: zero, upper boundary, next month', () => {
  const rows = [[3,3],[6,6],[9,9],[12,12],[18,16],[24,20],[36,28],[48,33],[60,38],[72,43],[84,48],[96,53],[108,58],[120,64],[132,70],[144,76],[156,82],[168,88],[180,94],[181,100]];
  assert.equal(lib.frenchDepreciation(0),0);
  let previous=0;
  for (const [limit, rate] of rows) {
    assert.equal(lib.frenchDepreciation(previous+1),rate);
    assert.equal(lib.frenchDepreciation(limit),rate);
    previous=limit;
  }
});
test('Calendar age rounds started months upward, including leap and month ends', () => {
  for (const [first, end, months] of [
    ['2026-01-01','2026-01-01',0],['2026-01-01','2026-01-02',1],
    ['2026-01-01','2026-04-01',3],['2026-01-01','2026-04-02',4],
    ['2026-01-31','2026-02-28',1],['2026-01-31','2026-03-01',2],
    ['2024-02-29','2025-02-28',12],['2025-10-01','2026-07-01',9],
    ['2025-10-01','2026-07-02',10],
  ]) assert.equal(lib.frenchAgeMonths(first,end),months);
});
test('Official imported 2025 example: 9 months, 9% off original CO2 and mass', () => {
  const r = valid(calc({ firstRegistration:'2025-10-01', registration:'2026-07-01', co2:154, weightKg:1950 }));
  assert.equal(r.depreciation,9);
  assert.equal(r.co2,3663.66);
  assert.equal(r.weight,4113.20);
});
test('CO2 + weight cannot exceed historical cap, including after depreciation', () => {
  for (const [first, grams, cap] of [['2026-10-17',192,80000],['2026-10-17',191,80000],['2025-03-01',192,70000],['2024-01-01',193,60000]]) {
    const r = valid(calc({ firstRegistration:first, co2:grams, weightKg:9999 }));
    assert.ok(Math.abs(r.co2+r.weight-cap*(1-r.depreciation/100)) < 0.011);
  }
});
test('E85 applies 40% to emissions, not the bill; stops above 250 g/km', () => {
  assert.equal(valid(calc({ motor:'Flex‑fuel E85',co2:180 })).co2,50);
  assert.equal(valid(calc({ motor:'Flex‑fuel E85',co2:250 })).co2,4279);
  assert.equal(valid(calc({ motor:'Flex‑fuel E85',co2:251 })).co2,80000);
});
test('Family benefit is per child, refunded later, never deducted upfront', () => {
  const r = valid(calc({ co2:186,weightKg:1950,familyChildren:3 }));
  assert.equal(r.co2,64356);
  assert.equal(r.weight,6775);
  assert.equal(r.refund,70481);
  assert.equal(r.afterRefund,1146.76);
  assert.equal(r.total,71627.76);
  assert.ok(valid(calc({ co2:186,weightKg:2300,familyChildren:4 })).refund > valid(calc({ co2:186,weightKg:2300,familyChildren:3 })).refund);
});
test('Hybrids require correct year and PHEV autonomy eligibility', () => {
  assert.equal(valid(calc({ motor:'Hybride non rechargeable',weightKg:1550 })).weight,0);
  assert.equal(valid(calc({ motor:'Hybride rechargeable (PHEV)',weightKg:1650,phevLongRange:true })).weight,0);
  assert.equal(valid(calc({ motor:'Hybride rechargeable (PHEV)',weightKg:1650,phevLongRange:false })).weight,510);
  assert.equal(valid(calc({ firstRegistration:'2024-10-17',motor:'Hybride rechargeable (PHEV)',weightKg:2500,phevLongRange:true })).weight,0);
  assert.ok(valid(calc({ firstRegistration:'2025-10-17',motor:'Hybride rechargeable (PHEV)',weightKg:2500,phevLongRange:true })).weight > 0);
});
test('Electricity/hydrogen and disability exempt malus only; Hauts-de-France 50% region', () => {
  for (const changes of [{motor:'Électrique/Hydrogène'},{disabled:true}]) {
    const r = valid(calc({ ...changes,co2:300,weightKg:3000 }));
    assert.equal(r.co2+r.weight,0);
    assert.equal(r.regional,483);
  }
  assert.equal(valid(calc({motor:'Électrique/Hydrogène',region:'Hauts‑de‑France'})).regional,151);
});
test('Pre-2015 zero malus, older than ten years half regional, no bogus recent schedule', () => {
  const r = valid(calc({firstRegistration:'2014-12-31',co2:300,weightKg:3000}));
  assert.equal(r.co2+r.weight,0);
  assert.equal(r.regional,241);
  assert.equal(r.scheduleYear,null);
});
test('Unsupported years/norms, bad dates, bad numbers and expired validity block estimates', () => {
  for (const changes of [
    {firstRegistration:'2015-01-01'},{firstRegistration:'2020-12-31'},
    {co2Standard:'NEDC'},{co2Standard:'non-UE'},
    {registration:'2027-01-01'},{registration:'2026-03-31'},
    {firstRegistration:'2026-10-18'},{firstRegistration:'2026-02-30'},
    {firstRegistration:''},{registration:''},{cv:0},{cv:1.5},{cv:NaN},
    {co2:-1},{co2:Infinity},{weightKg:0},{weightKg:NaN},{familyChildren:2},
  ]) assert.equal(calc(changes).ok,false,JSON.stringify(changes));
  assert.equal(valid(calc({registration:'2026-04-01',firstRegistration:'2026-04-01'})).depreciation,0);
  valid(calc({registration:'2026-12-31'}));
});
