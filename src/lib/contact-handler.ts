import { createHash, randomUUID } from 'node:crypto';
import {
  ContactError, MAX_BODY_BYTES, issueContactToken, readMailConfig,
  sendContactMail, validateContact, verifyContactToken, type MailSender,
} from './contact-mail';

const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED = 2_000;

// Additional per-instance burst protection only, NOT a distributed quota.
// Signed timed forms, honeypot, origin and payload checks don't depend on memory.
export function createBurstGuard() {
  const attempts = new Map<string, { count: number; expires: number }>();
  return (key: string, now = Date.now()) => {
    for (const [id, entry] of attempts) if (entry.expires <= now) attempts.delete(id);
    const entry = attempts.get(key);
    if (!entry) {
      if (attempts.size >= MAX_TRACKED) return false;
      attempts.set(key, { count: 1, expires: now + WINDOW_MS });
      return true;
    }
    return ++entry.count <= 5;
  };
}

async function readBody(request: Request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    throw new ContactError(413, 'too_large', 'Le message est trop volumineux (32 Ko maximum).');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ContactError(400, 'invalid_json', 'Le formulaire est incomplet.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      (async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_BODY_BYTES) throw new ContactError(413, 'too_large', 'Le message est trop volumineux (32 Ko maximum).');
          chunks.push(value);
        }
        try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown; }
        catch { throw new ContactError(400, 'invalid_json', 'Le formulaire est illisible. Réessayez sans fermer la page.'); }
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ContactError(408, 'read_timeout', 'La réception du formulaire a pris trop de temps. Votre texte est conservé.')), 5_000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

type Dependencies = {
  env?: Record<string, string | undefined>;
  send?: MailSender;
  allow?: (key: string) => boolean;
  now?: () => number;
  log?: (entry: { event: string; reference: string; code?: string }) => void;
};

export function createContactHandlers(deps: Dependencies = {}) {
  const env = deps.env ?? process.env;
  const send = deps.send ?? sendContactMail;
  const allow = deps.allow ?? createBurstGuard();
  const now = deps.now ?? Date.now;
  const log = deps.log ?? (entry => console.info(JSON.stringify(entry)));
  const json = (data: object, status = 200) => Response.json(data, {
    status, headers: { 'Cache-Control': 'no-store', ...(status === 429 ? { 'Retry-After': '900' } : {}) },
  });
  function failure(error: unknown, reference: string) {
    const timeout = error && typeof error === 'object' && 'code' in error && error.code === 'ETIMEDOUT';
    const known = error instanceof ContactError ? error : new ContactError(timeout ? 504 : 502,
      timeout ? 'smtp_timeout' : 'smtp_failure',
      timeout
        ? 'Le service d’envoi n’a pas confirmé la prise en charge à temps. Votre texte est conservé. Contactez-nous par téléphone ou WhatsApp avant de réessayer pour éviter un doublon.'
        : 'L’envoi n’a pas pu être confirmé. Votre texte est conservé ; contactez-nous par téléphone ou WhatsApp.');
    // No email addresses, messages, SMTP replies, credentials or raw exceptions.
    log({ event: 'contact_failed', reference, code: known.code });
    return json({ ok: false, code: known.code, error: known.message, reference }, known.status);
  }
  return {
    async GET() {
      const reference = randomUUID();
      try {
        readMailConfig(env);
        return json({ token: issueContactToken(env, now()) });
      } catch (error) { return failure(error, reference); }
    },
    async POST(request: Request) {
      const reference = randomUUID();
      try {
        const origin = request.headers.get('origin');
        const host = request.headers.get('host') ?? new URL(request.url).host;
        if (!origin || new URL(origin).host !== host || request.headers.get('sec-fetch-site') === 'cross-site') {
          throw new ContactError(403, 'origin_denied', 'L’envoi doit être effectué depuis le formulaire du site.');
        }
        if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
          throw new ContactError(415, 'invalid_type', 'Le formulaire doit être envoyé au format JSON.');
        }
        const client = createHash('sha256').update(request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown').digest('hex');
        if (!allow(client)) {
          throw new ContactError(429, 'rate_limited', 'Trop de tentatives. Patientez 15 minutes ou contactez-nous par téléphone ou WhatsApp.');
        }
        const body = await readBody(request);
        const message = validateContact(body);
        verifyContactToken((body as Record<string, unknown>).token, env, now());
        const config = readMailConfig(env);
        await send(config, message, reference);
        log({ event: 'contact_accepted', reference });
        return json({ ok: true, reference });
      } catch (error) { return failure(error, reference); }
    },
  };
}
