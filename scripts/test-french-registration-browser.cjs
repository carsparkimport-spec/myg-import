// With Server running and Chromium started with --remote-debugging-port=9222:
// node scripts/test-french-registration-browser.cjs
const assert = require('node:assert/strict');
const WebSocket = require('next/dist/compiled/ws');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const tabs = await (await fetch('http://127.0.0.1:9222/json')).json();
  const socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.on('open', resolve));
  let id = 0;
  const pending = new Map(), errors = [], failedRequests = [];
  socket.on('message', raw => {
    const message = JSON.parse(raw);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) {
      failedRequests.push(message.params.response.url);
    }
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
  const text = () => evaluate('document.body.innerText.replace(/[\\u00a0\\u202f]/g," ")');
  const waitFor = async check => {
    for (let i = 0; i < 120; i++) {
      if (await check()) return;
      await pause(250);
    }
    throw new Error('Timed out waiting for simulator');
  };
  const change = async (label, value) => {
    await evaluate(`(() => {
      const label = [...document.querySelectorAll('label')].find(l => l.textContent.trim().startsWith(${JSON.stringify(label)}));
      if (!label) throw new Error('Missing label');
      const el = label.control || label.querySelector('input,select') || label.parentElement.querySelector('input,select');
      if (el.type === 'checkbox') el.click();
      else {
        const prototype = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', {bubbles:true}));
        el.dispatchEvent(new Event('change', {bubbles:true}));
      }
    })()`);
    await pause(150);
  };
  try {
    await send('Runtime.enable');
    await send('Network.enable');
    const origin = process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : 'http://127.0.0.1:5000';
    await send('Page.navigate', { url: `${origin}/eu/simulateur` });
    await waitFor(async () => (await text()).includes('Première immatriculation'));
    // Deterministic reference dates; the UI defaults to today's date.
    await change('Immatriculation prévue', '2026-10-17');
    await change('Première immatriculation', '2026-10-17');
    assert.ok((await text()).includes('2 010,76'));
    assert.ok(!(await text()).includes('provisoire'));
    await change('Première immatriculation','2025-10-01');
    await change('Immatriculation prévue','2026-07-01');
    await change('Émissions CO₂','154');
    await change('Poids (kg','1950');
    assert.ok((await text()).includes('Décote import : 9 %'));
    assert.ok((await text()).includes('3 663,66'));
    assert.ok((await text()).includes('4 113,20'));
    await change('Première immatriculation','2026-07-01');
    await change('Émissions CO₂','186');
    await change('Famille nombreuse',true);
    assert.ok((await text()).includes('70 481,00'));
    assert.ok((await text()).includes('71 627,76'));
    await change('Nombre d’enfants','4');
    assert.ok(!(await text()).includes('70 481,00'));
    await change('Réception et norme','NEDC');
    assert.ok((await text()).includes('Non calculable'));
    assert.ok(await evaluate('!!document.querySelector("[role=alert]")'));
    await change('Réception et norme','WLTP');
    await change('Première immatriculation','2020-01-01');
    assert.ok((await text()).includes('Non calculable'));
    await change('Première immatriculation','2026-07-01');
    await change('Immatriculation prévue','2027-01-01');
    assert.ok((await text()).includes('Non calculable'));
    await change('Immatriculation prévue','2026-07-01');
    await change('Pays','Belgique');
    await waitFor(async () => (await text()).includes('Région de résidence (Belgique)'));
    assert.ok(!(await text()).includes('Première immatriculation (à l’étranger pour un import)'));
    await change('Pays','France');
    assert.ok(!(await text()).includes('Non calculable'));
    await send('Emulation.setDeviceMetricsOverride', { width:390,height:844,deviceScaleFactor:1,mobile:true });
    await pause(200);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'));
    assert.deepEqual(errors,[]);
    assert.ok(!failedRequests.some(url => /malus_fr_|_next\/static/.test(url)),JSON.stringify(failedRequests));
    console.log('Browser checks passed: 2026 defaults, import dates, family refund, unsupported cases, country switch, mobile width, no runtime errors.');
    if (failedRequests.length) console.log('Other failed requests:',failedRequests);
  } finally {
    socket.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
