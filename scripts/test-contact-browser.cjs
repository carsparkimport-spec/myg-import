// Start Chromium with --remote-debugging-port=9222 first.
// No external email: every POST is intercepted inside this isolated test tab.
const assert = require('node:assert/strict');
const WebSocket = require('next/dist/compiled/ws');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const tabs = await (await fetch('http://127.0.0.1:9222/json')).json();
  const socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.on('open', resolve));
  let id = 0;
  const pending = new Map();
  socket.on('message', raw => {
    const msg = JSON.parse(raw);
    if (!pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const wait = async expression => {
    for (let n = 0; n < 120; n++) {
      if (await evaluate(expression)) return;
      await pause(250);
    }
    throw new Error('Timed out: ' + expression);
  };
  try {
    await send('Page.enable');
    // Mock installation before navigation prevents any real API use, even after SMTP is configured.
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.__contactMode = 'unconfigured';
      window.__contactPosts = 0;
      const actualFetch = window.fetch.bind(window);
      window.fetch = async (input, init = {}) => {
        const url = typeof input === 'string' ? input : input.url;
        if (!url.includes('/api/contact')) return actualFetch(input, init);
        if ((init.method || 'GET') === 'GET') {
          return window.__contactMode === 'unconfigured'
            ? Response.json({ ok:false, error:'L’envoi par formulaire est momentanément indisponible. Votre texte est conservé.' }, {status:503})
            : Response.json({token:'mock-token-no-email'});
        }
        window.__contactPosts++;
        await new Promise(resolve => setTimeout(resolve, 800));
        if (window.__contactMode === 'failure') return Response.json({ok:false,error:'Test refus SMTP'}, {status:502});
        return Response.json({ok:true,reference:'AUTOMATED-TEST-NO-EMAIL'});
      };
    ` });
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `https://${process.env.REPLIT_DEV_DOMAIN}/contact` });
    await wait(`!!document.querySelector('[role="alert"]')`);
    assert.equal(await evaluate(`document.querySelector('button[type=submit]').disabled`), true);
    assert.equal(await evaluate(`!!document.querySelector('a[href^="tel:"]') && !!document.querySelector('a[href^="https://wa.me/"]')`), true);
    console.log('PASS missing configuration: clear error, no success, alternatives accessible');
    await evaluate(`window.__contactMode = 'failure'; [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Réessayer de préparer')).click()`);
    await wait(`!document.querySelector('button[type=submit]').disabled`);
    await evaluate(`(() => {
      for (const [id,value] of Object.entries({
        'contact-name':'Visiteur test','contact-email':'visitor@example.test',
        'contact-message':'Bonjour, test automatique sans aucun envoi réel.'
      })) {
        const el=document.getElementById(id);
        Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(el,value);
        el.dispatchEvent(new Event('input',{bubbles:true}));
      }
      document.querySelector('form').requestSubmit();
      document.querySelector('form').requestSubmit();
    })()`);
    await wait(`document.querySelector('button[type=submit]').textContent.includes('Envoi en cours')`);
    assert.equal(await evaluate(`document.getElementById('contact-message').readOnly`), true);
    await wait(`document.querySelector('[role=alert]')?.textContent.includes('Test refus SMTP')`);
    assert.equal(await evaluate('window.__contactPosts'), 1);
    for (const [id, value] of Object.entries({
      'contact-name': 'Visiteur test', 'contact-email': 'visitor@example.test',
      'contact-message': 'Bonjour, test automatique sans aucun envoi réel.',
    })) assert.equal(await evaluate(`document.getElementById(${JSON.stringify(id)}).value`), value);
    assert.equal(await evaluate(`document.body.textContent.includes('Message pris en charge')`), false);
    console.log('PASS refusal: all fields retained, no false success, one POST despite double submit');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true);
    console.log('PASS mobile 390px: no horizontal overflow');
    await evaluate(`window.__contactMode='success'; document.querySelector('form').requestSubmit()`);
    await wait(`document.body.textContent.includes('Message pris en charge')`);
    assert.equal(await evaluate('window.__contactPosts'), 2);
    assert.equal(await evaluate(`document.body.textContent.includes('Cela ne garantit pas encore sa réception')`), true);
    assert.equal(await evaluate(`document.body.textContent.includes('AUTOMATED-TEST-NO-EMAIL')`), true);
    console.log('PASS acceptance: success only after response; reference and honest delivery wording');
  } finally { socket.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
