// Optional browser check. Start Chromium with --remote-debugging-port=9222 first.
// Run with the development workflow active: node scripts/test-belgian-registration-browser.cjs
const assert = require('node:assert/strict');
const { writeFileSync } = require('node:fs');
const WebSocket = require('next/dist/compiled/ws');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const tabs = await (await fetch('http://127.0.0.1:9222/json')).json();
  const socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.on('open', resolve));
  let id = 0;
  const pending = new Map();
  const runtimeErrors = [];
  socket.on('message', raw => {
    const message = JSON.parse(raw);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const output = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (output.exceptionDetails) throw new Error(JSON.stringify(output.exceptionDetails));
    return output.result.value;
  };
  const change = async (label, value) => {
    await evaluate(`(() => {
      const label = [...document.querySelectorAll('label')].find(l =>
        l.querySelector('span')?.textContent === ${JSON.stringify(label)} ||
        l.textContent === ${JSON.stringify(label)});
      if (!label) throw new Error('Label missing: ' + ${JSON.stringify(label)});
      const el = label.control || label.querySelector('input, select');
      if (!el) throw new Error('Control missing');
      const prototype = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      if (el.type === 'checkbox') el.click();
      else {
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()`);
    await pause(100);
  };
  const text = async () => (await evaluate('document.body.innerText'))
    .replace(/BUDGET DE LA PREMIÈRE ANNÉE/g, 'Budget de la première année');
  const checkAmounts = async expected => {
    const body = (await text()).replace(/[\s\u00a0\u202f]/g, '');
    for (const amount of expected) assert.ok(body.includes(amount.replace(/\s/g, '')), `Amount missing ${amount}`);
    assert.ok(body.includes('Budgetdelapremièreannée'));
  };
  const valueOf = label => evaluate(`(() => {
    const label = [...document.querySelectorAll('label')].find(l => l.querySelector('span')?.textContent === ${JSON.stringify(label)});
    return label?.querySelector('input, select')?.value;
  })()`);
  const waitFor = async expression => {
    for (let attempt = 0; attempt < 120; attempt++) {
      if (await evaluate(expression)) return;
      await pause(500);
    }
    throw new Error('Timed out: ' + expression);
  };
  try {
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `https://${process.env.REPLIT_DEV_DOMAIN}/eu/simulateur` });
    for (let attempt = 0; attempt < 120; attempt++) {
      if (await evaluate(`!!document.querySelector('#simulator-country') && !document.querySelector('nextjs-portal')?.innerText.includes('Compiling')`)) break;
      await pause(500);
    }
    await pause(1500);
    await change('Pays', 'Belgique');
    assert.ok((await text()).includes('Complétez ou corrigez'));
    assert.ok(!(await text()).includes('Budget de la première année'));
    await change('Motorisation', 'essence');
    await change('Date d’immatriculation en Belgique', '2026-10-08');
    await change('Date de première mise en circulation', '2026-10-08');
    await change('Puissance P2 (kW)', '100');
    await change('CV fiscaux belges', '11');
    await change('CO₂ (g/km)', '136');
    await change('MMA F1 (kg)', '1838');
    await checkAmounts(['515,20', '561,00', '1 076,20']);
    console.log('Wallonie: reactive validated totals OK');

    await change('Région de résidence (Belgique)', 'Bruxelles');
    await checkAmounts(['634,89', '561,00', '1 195,89']);
    assert.ok(!(await text()).includes('MMA F1 (kg)'));
    console.log('Bruxelles: preserved data and conditional inputs OK');

    await change('Région de résidence (Belgique)', 'Flandre');
    await change('Norme Euro', '6');
    await change('CO₂ (g/km)', '149');
    const biv = Math.round((((149 * 1.245 / 246) ** 6 * 4500) + 28.54) * 100) / 100;
    await checkAmounts([biv.toFixed(2).replace('.', ','), '476,96']);
    await change('Motorisation', 'electrique');
    await checkAmounts(['61,50', '107,16', '168,66']);
    assert.ok(!(await text()).includes('Puissance P2 (kW)'));
    console.log('Flandre: WLTP formula, annual tax and electric flat rates OK');

    await change('Région de résidence (Belgique)', 'Wallonie');
    await checkAmounts(['50,00', '107,18', '157,18']);
    await change('Motorisation', 'hybride-essence');
    assert.ok((await text()).includes('SIMPLE non pondérée'));
    // Ordinary CO2 must not silently become Walloon simple hybrid CO2.
    assert.ok(!(await text()).includes('Budget de la première année'));
    await change('CO₂ (g/km)', '149');
    await change('MMA F1 (kg)', '2000');
    await change('Type de réduction', 'large');
    assert.ok(!(await text()).includes('Budget de la première année'));
    await evaluate(`document.querySelector('input[type=checkbox]').click()`);
    await pause(100);
    assert.ok((await text()).includes('Réduction appliquée'));
    const href = await evaluate(`[...document.querySelectorAll('a')].find(a=>a.textContent.includes('Vérifier toutes les conditions')).href`);
    assert.ok(href.includes('reductions-TMC.html'));
    await change('MMA F1 (kg)', '1800');
    assert.ok((await text()).includes('1 839 et 2 749'));
    assert.ok(!(await text()).includes('Budget de la première année'));
    await change('Type de réduction', 'none');
    await change('MMA F1 (kg)', '1838');
    await change('Puissance P2 (kW)', '');
    assert.ok(!(await text()).includes('Budget de la première année'));
    await change('Puissance P2 (kW)', '100');
    await change('Frais complémentaires manuels (€)', '-1');
    assert.ok(!(await text()).includes('Budget de la première année'));
    await change('Frais complémentaires manuels (€)', '30');
    await change('Date d’immatriculation en Belgique', '2027-07-01');
    assert.ok(!(await text()).includes('Budget de la première année'));
    await change('Date d’immatriculation en Belgique', '2026-10-08');
    await change('Motorisation', 'essence');
    await change('CO₂ (g/km)', '136');
    await checkAmounts(['515,20', '545,20', '561,00', '1 106,20']);
    console.log('Family eligibility, empty data, fees and date validation OK');

    await evaluate(`document.querySelector('section[aria-live]').scrollIntoView({block:'center'})`);
    const desktop = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync('/tmp/myg-belgian-desktop.png', Buffer.from(desktop.data, 'base64'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await pause(500);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= 390'), true);
    const mobile = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync('/tmp/myg-belgian-mobile.png', Buffer.from(mobile.data, 'base64'));
    console.log('390px mobile: no horizontal overflow, screenshots saved in /tmp');
    await change('Pays', 'France');
    assert.ok((await text()).includes('Calcul France'));
    assert.ok(!(await text()).includes('Préparez votre immatriculation'));
    // Start from a real published PHEV detail page, not arbitrary query-string specifications.
    const stock = await evaluate(`fetch('/api/vehicles').then(r => r.json())`);
    const phev = stock.find(v => v.fuel === 'Hybride rechargeable essence' && v.details?.CO2?.includes('WLTP'));
    assert.ok(phev, 'Published PHEV fixture missing');
    await send('Page.navigate', { url: `https://${process.env.REPLIT_DEV_DOMAIN}/eu/voiture/${encodeURIComponent(phev.id)}` });
    await waitFor(`[...document.querySelectorAll('a')].some(a => a.textContent.includes('Simuler l’immatriculation en Belgique'))`);
    await pause(1500);
    const link = await evaluate(`[...document.querySelectorAll('a')].find(a => a.textContent.includes('Simuler l’immatriculation en Belgique')).getAttribute('href')`);
    assert.equal(link, `/eu/simulateur?vehicle=${encodeURIComponent(phev.id)}`);
    await evaluate(`[...document.querySelectorAll('a')].find(a => a.textContent.includes('Simuler l’immatriculation en Belgique')).click()`);
    await waitFor(`document.body.innerText.includes(${JSON.stringify('Simulation pour ' + phev.make + ' ' + phev.model)})`);
    assert.equal(await evaluate(`document.querySelector('#simulator-country').value`), 'Belgique');
    for (const label of ['Puissance P2 (kW)', 'CV fiscaux belges', 'MMA F1 (kg)', 'CO₂ (g/km)', 'Date de première mise en circulation']) {
      assert.equal(await valueOf(label), '', label);
    }
    assert.equal(await valueOf('Motorisation'), 'hybride-essence');
    assert.ok(!(await text()).includes('Budget de la première année'));
    await change('Date de première mise en circulation', '2026-01-01');
    await change('CV fiscaux belges', '10');
    await change('CO₂ (g/km)', '136');
    await change('Région de résidence (Belgique)', 'Flandre');
    const advertisedCo2 = phev.details.CO2.match(/^(\d+)/)[1];
    assert.equal(await valueOf('CO₂ (g/km)'), advertisedCo2);
    assert.equal(await valueOf('CV fiscaux belges'), '10');
    await change('Date de première mise en circulation', '2020-01-01');
    assert.equal(await valueOf('CO₂ (g/km)'), '', 'WLTP must not be relabeled NEDC');
    await change('Date de première mise en circulation', '2026-01-01');
    assert.equal(await valueOf('CO₂ (g/km)'), advertisedCo2);
    await change('Région de résidence (Belgique)', 'Wallonie');
    assert.equal(await valueOf('CO₂ (g/km)'), '136', 'Manual Walloon CO2 preserved');
    await change('Région de résidence (Belgique)', 'Bruxelles');
    assert.equal(await valueOf('CV fiscaux belges'), '10');
    assert.ok(!(await text()).includes('MMA F1 (kg)'));
    console.log('Stock CTA, PHEV-safe prefill, regional data isolation and editable values OK');

    await send('Page.reload');
    await waitFor(`document.body.innerText.includes(${JSON.stringify('Simulation pour ' + phev.make + ' ' + phev.model)})`);
    assert.equal(await valueOf('CV fiscaux belges'), '', 'Reload restores only known announcement data');
    assert.equal(await valueOf('CO₂ (g/km)'), '');

    const petrol = stock.find(v => v.fuel === 'Essence' && v.details?.CO2?.includes('WLTP'));
    assert.ok(petrol);
    await send('Page.navigate', { url: `https://${process.env.REPLIT_DEV_DOMAIN}/eu/simulateur?vehicle=${encodeURIComponent(petrol.id)}` });
    await waitFor(`document.body.innerText.includes(${JSON.stringify('Simulation pour ' + petrol.make + ' ' + petrol.model)})`);
    assert.equal(await valueOf('Motorisation'), 'essence');
    assert.equal(await valueOf('CO₂ (g/km)'), petrol.details.CO2.match(/^(\d+)/)[1]);
    assert.equal(await valueOf('CV fiscaux belges'), '');
    assert.equal(await valueOf('MMA F1 (kg)'), '');
    console.log('Petrol stock: compatible emissions reused without invented fiscal fields');

    await send('Page.navigate', { url: `https://${process.env.REPLIT_DEV_DOMAIN}/eu/simulateur?vehicle=missing-announcement&cv=25&mma=2000` });
    await waitFor(`document.body.innerText.includes('Cette annonce n’est plus disponible')`);
    assert.equal(await valueOf('CV fiscaux belges'), '');
    assert.equal(await valueOf('MMA F1 (kg)'), '');
    assert.equal(await valueOf('Motorisation'), '');
    assert.ok(!(await text()).includes('Budget de la première année'));
    console.log('Missing stock: explicit error and blank manual form; arbitrary query fields ignored');
    assert.deepEqual(runtimeErrors, []);
    console.log('France preserved; no browser runtime exceptions. All checks passed.');
  } finally {
    socket.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
