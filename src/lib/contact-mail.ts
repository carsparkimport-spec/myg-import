import nodemailer from 'nodemailer';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Never accept the destination, sender or SMTP settings from the browser.
export const CONTACT_RECIPIENT = 'm.guilloux@myg-import.com';
export const MAX_BODY_BYTES = 32_768;
export const MIN_FILL_MS = 3_000;
const TOKEN_TTL_MS = 60 * 60_000;
const EMAIL = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i;
const CONTROL = /[\u0000-\u001f\u007f]/;
type Env = Record<string, string | undefined>;

export class ContactError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function validEmail(value: string): boolean {
  return value.length <= 254 && !CONTROL.test(value) && EMAIL.test(value);
}

export function readMailConfig(env: Env = process.env) {
  const port = Number(env.CONTACT_SMTP_PORT);
  const host = env.CONTACT_SMTP_HOST?.trim();
  const user = env.CONTACT_SMTP_USER;
  const pass = env.CONTACT_SMTP_PASSWORD;
  const from = env.CONTACT_SMTP_FROM?.trim();
  // Only TLS submission ports. Never downgrade or disable certificate checks.
  if (!host || /[\s/:]/.test(host) || ![465, 587].includes(port) ||
      !user || !pass || !from || !validEmail(from)) {
    throw new ContactError(503, 'not_configured',
      'L’envoi par formulaire est momentanément indisponible. Contactez-nous par téléphone ou WhatsApp ; votre texte est conservé.');
  }
  return { host, port, user, pass, from };
}

function signingSecret(env: Env) {
  const secret = env.CONTACT_FORM_SECRET || env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new ContactError(503, 'not_configured',
      'L’envoi par formulaire est momentanément indisponible. Contactez-nous par téléphone ou WhatsApp ; votre texte est conservé.');
  }
  return secret;
}

// Stateless, shared-key verification works across autoscale instances.
export function issueContactToken(env: Env = process.env, now = Date.now()) {
  const payload = `${now}.${randomBytes(18).toString('base64url')}`;
  const signature = createHmac('sha256', signingSecret(env)).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyContactToken(token: unknown, env: Env = process.env, now = Date.now()) {
  if (typeof token !== 'string' || !/^\d{13}\.[\w-]{24}\.[\w-]{43}$/.test(token)) {
    throw new ContactError(400, 'invalid_form', 'Le formulaire a expiré. Patientez quelques secondes puis réessayez ; votre texte est conservé.');
  }
  const [time, nonce, signature] = token.split('.');
  const expected = createHmac('sha256', signingSecret(env)).update(`${time}.${nonce}`).digest();
  const age = now - Number(time);
  if (!timingSafeEqual(expected, Buffer.from(signature, 'base64url')) || age < MIN_FILL_MS || age > TOKEN_TTL_MS) {
    throw new ContactError(400, 'invalid_form', 'Le formulaire a expiré ou a été envoyé trop vite. Patientez quelques secondes puis réessayez ; votre texte est conservé.');
  }
}

export function validateContact(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ContactError(400, 'invalid_fields', 'Vérifiez votre nom, votre adresse email et votre message.');
  }
  const data = body as Record<string, unknown>;
  if (typeof data.website !== 'string' || data.website !== '') {
    // Do not pretend a trapped bot's message was sent.
    throw new ContactError(400, 'invalid_form', 'Le formulaire ne peut pas être envoyé. Contactez-nous par téléphone ou WhatsApp.');
  }
  if (typeof data.name !== 'string' || typeof data.email !== 'string' || typeof data.message !== 'string') {
    throw new ContactError(400, 'invalid_fields', 'Renseignez votre nom, votre adresse email et votre message.');
  }
  const name = data.name.trim();
  const email = data.email.trim();
  const message = data.message.trim();
  if (!name || name.length > 120 || CONTROL.test(name) || !validEmail(email) ||
      message.length < 10 || message.length > 5_000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message)) {
    throw new ContactError(400, 'invalid_fields',
      'Vérifiez votre nom (120 caractères maximum), votre email et votre message (10 à 5 000 caractères).');
  }
  return { name, email, message };
}

export type ContactMessage = ReturnType<typeof validateContact>;
export type MailConfig = ReturnType<typeof readMailConfig>;
export type MailSender = (config: MailConfig, message: ContactMessage, reference: string) => Promise<void>;

export const sendContactMail: MailSender = async (config, message, reference) => {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: true,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      (async () => {
        const result = await transport.sendMail({
          from: { name: 'MYG Import — Formulaire', address: config.from },
          to: CONTACT_RECIPIENT,
          replyTo: { name: message.name, address: message.email },
          envelope: { from: config.from, to: [CONTACT_RECIPIENT] },
          subject: `Contact MYG — ${reference}`,
          text: `Message reçu depuis le formulaire MYG Import\nRéférence : ${reference}\n\nNom : ${message.name}\nEmail de réponse : ${message.email}\n\n${message.message}`,
        });
        if (!result.accepted.some(address => String(address).toLowerCase() === CONTACT_RECIPIENT) || result.rejected.length) {
          throw new ContactError(502, 'smtp_rejected',
            'Le service d’envoi n’a pas accepté votre message. Votre texte est conservé ; contactez-nous par téléphone ou WhatsApp.');
        }
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ContactError(504, 'smtp_timeout',
          'Le service d’envoi n’a pas confirmé la prise en charge à temps. Votre texte est conservé. Pour éviter un doublon, contactez-nous par téléphone ou WhatsApp avant de réessayer.')), 25_000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    transport.close();
  }
};
