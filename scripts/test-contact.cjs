// No external email is sent. Run: node --test scripts/test-contact.cjs
const { readFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const nodemailer = require('nodemailer');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  cache.set(file, mod.exports);
  new Function('require', 'module', 'exports', code)(
    id => id.startsWith('.') ? load(path.resolve(path.dirname(file), `${id}.ts`)) : require(id),
    mod, mod.exports);
  return mod.exports;
}
const mail = load(path.resolve('src/lib/contact-mail.ts'));
const { createContactHandlers, createBurstGuard } = load(path.resolve('src/lib/contact-handler.ts'));
const env = {
  CONTACT_SMTP_HOST: 'smtp.example.test', CONTACT_SMTP_PORT: '587',
  CONTACT_SMTP_USER: 'test-user', CONTACT_SMTP_PASSWORD: 'fake-password',
  CONTACT_SMTP_FROM: 'form@example.test', CONTACT_FORM_SECRET: 'test-only-secret-'.repeat(4),
};
const now = 1794570000000;
const base = {
  name: 'Visiteur test', email: 'visitor@example.test', message: 'Bonjour, ceci est un test automatique sans envoi réel.',
  website: '', token: mail.issueContactToken(env, now - 5000),
};
const request = (body = base, headers = {}) => new Request('https://myg.example/contact', {
  method: 'POST', headers: { origin: 'https://myg.example', 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
function harness(overrides = {}) {
  const sent = [], logs = [];
  const handlers = createContactHandlers({
    env, now: () => now, send: async (...args) => { sent.push(args); },
    log: entry => logs.push(entry), ...overrides,
  });
  return { ...handlers, sent, logs };
}

test('success only after the SMTP sender resolves; fixed destination and safe logs', async () => {
  let release;
  const h = harness({ send: () => new Promise(resolve => { release = resolve; }) });
  let done = false;
  const pending = h.POST(request({ ...base, to: 'attacker@example.test', from: 'spoof@example.test' })).then(r => { done = true; return r; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false);
  release();
  const response = await pending;
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.equal(h.logs[0].event, 'contact_accepted');
  assert(!JSON.stringify(h.logs).includes(base.email));
  assert.equal(mail.CONTACT_RECIPIENT, 'm.guilloux@myg-import.com');
});
test('name/email/message validation, injection and bot trap fail without sending', async () => {
  const invalid = [
    { name: '' }, { name: 'A'.repeat(121) }, { name: 'Test\r\nBcc: bad@example.test' },
    { email: 'broken' }, { email: 'a@b.test\r\nBcc:x@y.test' },
    { message: 'court' }, { message: 'x'.repeat(5001) }, { website: 'spam' },
    { message: '\u0000message interdit' }, { name: 5 },
  ];
  for (const changes of invalid) {
    const h = harness();
    assert.equal((await h.POST(request({ ...base, ...changes }))).status, 400);
    assert.equal(h.sent.length, 0);
  }
});
test('bad JSON, wrong content type, cross-origin and missing origin fail closed', async () => {
  for (const [req, status] of [
    [request('{'), 400],
    [request(base, { 'content-type': 'text/plain' }), 415],
    [request(base, { origin: 'https://attacker.example' }), 403],
    [request(base, { origin: '' }), 403],
    [request(base, { 'sec-fetch-site': 'cross-site' }), 403],
  ]) {
    const h = harness();
    assert.equal((await h.POST(req)).status, status);
    assert.equal(h.sent.length, 0);
  }
});
test('size is checked using actual bytes even when Content-Length is absent or lies', async () => {
  for (const headers of [{}, { 'content-length': '1' }]) {
    const h = harness();
    const res = await h.POST(request('x'.repeat(32769), headers));
    assert.equal(res.status, 413);
    assert.equal(h.sent.length, 0);
  }
});
test('tokens reject tampering, expired, future, too-fast and missing values', async () => {
  for (const token of [
    undefined, 'invalid', base.token.replace(/\d/, '0'),
    mail.issueContactToken(env, now - 3600001), mail.issueContactToken(env, now + 1),
    mail.issueContactToken(env, now - 1000),
  ]) {
    const h = harness();
    const res = await h.POST(request({ ...base, token }));
    assert.equal(res.status, 400);
    assert.equal(h.sent.length, 0);
  }
});
test('form token works on another instance using the same signing secret', async () => {
  const h1 = harness({ now: () => now - 5000 });
  const token = (await (await h1.GET()).json()).token;
  const h2 = harness();
  assert.equal((await h2.POST(request({ ...base, token }))).status, 200);
  assert.equal(h2.sent.length, 1);
});
test('missing SMTP settings and missing signing key produce explicit 503', async () => {
  for (const missing of ['CONTACT_SMTP_HOST', 'CONTACT_SMTP_PORT', 'CONTACT_SMTP_USER', 'CONTACT_SMTP_PASSWORD', 'CONTACT_SMTP_FROM', 'CONTACT_FORM_SECRET']) {
    const h = harness({ env: { ...env, [missing]: '' } });
    assert.equal((await h.GET()).status, 503);
    assert.equal((await h.POST(request())).status, 503);
    assert.equal(h.sent.length, 0);
  }
});
test('SMTP refusal and timeout never return success or log SMTP replies/messages', async () => {
  for (const error of [
    Object.assign(new Error('private SMTP response'), { code: 'EAUTH' }),
    Object.assign(new Error('private SMTP response'), { code: 'ETIMEDOUT' }),
    new mail.ContactError(502, 'smtp_rejected', 'Le service a refusé le message.'),
  ]) {
    const h = harness({ send: async () => { throw error; } });
    const response = await h.POST(request());
    assert([502, 504].includes(response.status));
    const json = await response.json();
    assert.equal(json.ok, false);
    assert(!JSON.stringify(json).includes('private'));
    assert(!JSON.stringify(h.logs).includes('private'));
    assert(!JSON.stringify(h.logs).includes(base.message));
  }
});
test('per-instance burst guard returns 429 and expires after fifteen minutes', async () => {
  const h = harness();
  for (let n = 0; n < 5; n++) assert.equal((await h.POST(request())).status, 200);
  const res = await h.POST(request());
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '900');
  const guard = createBurstGuard();
  for (let n = 0; n < 5; n++) assert.equal(guard('one', now), true);
  assert.equal(guard('one', now), false);
  assert.equal(guard('one', now + 900001), true);
});
test('SMTP transport uses TLS, authorized sender, fixed envelope and visitor Reply-To', async () => {
  const original = nodemailer.createTransport;
  let settings, outgoing, closed = false;
  nodemailer.createTransport = opts => {
    settings = opts;
    return {
      sendMail: async mail => { outgoing = mail; return { accepted: ['m.guilloux@myg-import.com'], rejected: [] }; },
      close: () => { closed = true; },
    };
  };
  try {
    const config = mail.readMailConfig(env);
    await mail.sendContactMail(config, mail.validateContact(base), 'test-reference');
    assert.equal(settings.requireTLS, true);
    assert.equal(settings.secure, false);
    assert.equal(settings.logger, false);
    assert.equal(settings.disableFileAccess, true);
    assert.deepEqual(outgoing.envelope, { from: env.CONTACT_SMTP_FROM, to: ['m.guilloux@myg-import.com'] });
    assert.equal(outgoing.from.address, env.CONTACT_SMTP_FROM);
    assert.equal(outgoing.replyTo.address, base.email);
    assert.equal(outgoing.to, 'm.guilloux@myg-import.com');
    assert.equal(outgoing.html, undefined);
    assert.equal(closed, true);
    assert.throws(() => mail.readMailConfig({ ...env, CONTACT_SMTP_PORT: '25' }));
  } finally { nodemailer.createTransport = original; }
});
test('SMTP final refusal closes transport and fails, even if connection succeeded', async () => {
  const original = nodemailer.createTransport;
  let closed = false;
  nodemailer.createTransport = () => ({
    sendMail: async () => ({ accepted: [], rejected: ['m.guilloux@myg-import.com'] }),
    close: () => { closed = true; },
  });
  try {
    await assert.rejects(mail.sendContactMail(mail.readMailConfig(env), mail.validateContact(base), 'test'), error => error.code === 'smtp_rejected');
    assert.equal(closed, true);
  } finally { nodemailer.createTransport = original; }
});
test('total SMTP deadline closes a stalled transport without an automated retry', async () => {
  const original = nodemailer.createTransport;
  const nativeTimeout = global.setTimeout;
  let closed = false, calls = 0;
  nodemailer.createTransport = () => ({
    sendMail: () => { calls++; return new Promise(() => {}); },
    close: () => { closed = true; },
  });
  global.setTimeout = (fn, ms, ...args) => nativeTimeout(fn, ms === 25000 ? 1 : ms, ...args);
  try {
    await assert.rejects(mail.sendContactMail(mail.readMailConfig(env), mail.validateContact(base), 'test'), error => error.code === 'smtp_timeout' && error.status === 504);
    assert.equal(closed, true);
    assert.equal(calls, 1);
  } finally { nodemailer.createTransport = original; global.setTimeout = nativeTimeout; }
});
