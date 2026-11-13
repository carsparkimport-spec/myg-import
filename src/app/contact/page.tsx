"use client";

import Layout from '@/components/Layout';
import { useI18n } from '@/i18n/I18nProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Phone, Mail, MapPin, Clock, MessageCircle, ChevronRight } from 'lucide-react';

export default function ContactPage() {
  const { t } = useI18n();
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const [formReady, setFormReady] = useState(false);
  const token = useRef('');
  const submitting = useRef(false);

  const prepareForm = useCallback(async (signal?: AbortSignal) => {
    setFormReady(false);
    token.current = '';
    try {
      const response = await fetch('/api/contact', { cache: 'no-store', signal });
      const data = await response.json();
      if (!response.ok || typeof data.token !== 'string') {
        throw new Error(data.error || 'Le formulaire est indisponible. Contactez-nous par téléphone ou WhatsApp.');
      }
      token.current = data.token;
      setFormReady(true);
    } catch (cause) {
      if (!signal?.aborted) {
        setError(cause instanceof Error ? cause.message : 'Impossible de préparer le formulaire. Contactez-nous par téléphone ou WhatsApp.');
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void prepareForm(controller.signal);
    return () => controller.abort();
  }, [prepareForm]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    if (!token.current) {
      setError('Le formulaire n’est pas disponible. Votre texte est conservé. Contactez-nous par téléphone ou WhatsApp.');
      return;
    }
    const form = e.currentTarget;
    const name = (form.elements.namedItem('name') as HTMLInputElement).value;
    const email = (form.elements.namedItem('email') as HTMLInputElement).value;
    const message = (form.elements.namedItem('message') as HTMLTextAreaElement).value;
    const website = (form.elements.namedItem('website') as HTMLInputElement).value;
    submitting.current = true;
    setSending(true);
    setError('');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message, website, token: token.current }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || data.ok !== true || typeof data.reference !== 'string') {
        if (data.code === 'invalid_form') void prepareForm();
        throw new Error(data.error || 'L’envoi n’a pas pu être confirmé. Votre texte est conservé ; contactez-nous par téléphone ou WhatsApp.');
      }
      setReference(data.reference);
      setSent(true);
    } catch (cause) {
      setError(controller.signal.aborted
        ? 'La confirmation prend trop de temps. Votre texte est conservé. Pour éviter un doublon, contactez-nous par téléphone ou WhatsApp avant de réessayer.'
        : cause instanceof Error ? cause.message : 'L’envoi n’a pas pu être confirmé. Votre texte est conservé ; contactez-nous par téléphone ou WhatsApp.');
    } finally {
      clearTimeout(timeout);
      submitting.current = false;
      setSending(false);
    }
  }

  return (
    <Layout>
      <main className="bg-[#0d0d0d] text-white min-h-screen">

        {/* ── HERO ── */}
        <div className="relative w-full h-[32vh] min-h-[260px] overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center scale-105"
            style={{ backgroundImage: "url('/images/backgrounds/fond_site_import_1920x1080.jpg')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/20 to-[#0d0d0d]" />
          <div className="relative z-10 h-full flex flex-col items-center justify-center text-center px-6">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight">Nous Contacter</h1>
            <p className="mt-3 text-gray-300 text-base max-w-md">
              Une question, un projet ? On vous répond sous 24h.
            </p>
          </div>
        </div>

        {/* ── CONTENT ── */}
        <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-12">

          {/* ── LEFT – Info ── */}
          <div className="space-y-8">

            {/* Quick CTAs */}
            <div className="space-y-3">
              <a
                href="https://wa.me/352661408330?text=Bonjour%2C%20je%20souhaite%20en%20savoir%20plus%20sur%20vos%20services."
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 bg-[#25D366] hover:bg-[#20bd5a] text-white rounded-xl px-6 py-4 font-bold transition-all group"
              >
                <MessageCircle className="w-6 h-6 flex-shrink-0" />
                <span className="flex-1">Écrire sur WhatsApp</span>
                <ChevronRight className="w-5 h-5 opacity-60 group-hover:translate-x-1 transition-transform" />
              </a>
              <a
                href="tel:+352661408330"
                className="flex items-center gap-4 bg-[#151515] hover:bg-[#1e1e1e] border border-white/10 text-white rounded-xl px-6 py-4 font-bold transition-all group"
              >
                <Phone className="w-6 h-6 flex-shrink-0 text-red-400" />
                <span className="flex-1">+352 661 408 330</span>
                <ChevronRight className="w-5 h-5 opacity-60 group-hover:translate-x-1 transition-transform" />
              </a>
              <a
                href="mailto:m.guilloux@myg-import.com"
                className="flex items-center gap-4 bg-[#151515] hover:bg-[#1e1e1e] border border-white/10 text-white rounded-xl px-6 py-4 font-bold transition-all group"
              >
                <Mail className="w-6 h-6 flex-shrink-0 text-red-400" />
                <span className="flex-1">m.guilloux@myg-import.com</span>
                <ChevronRight className="w-5 h-5 opacity-60 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>

            {/* Hours */}
            <div className="bg-[#151515] border border-white/5 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3 mb-2">
                <Clock className="w-5 h-5 text-red-400" />
                <h2 className="font-bold text-lg">Horaires</h2>
              </div>
              <div className="space-y-2 text-sm text-gray-300">
                <div className="flex justify-between">
                  <span>Lundi – Vendredi</span>
                  <span className="text-white font-medium">9h – 19h</span>
                </div>
                <div className="flex justify-between">
                  <span>Samedi</span>
                  <span className="text-white font-medium">Sur rendez-vous</span>
                </div>
                <div className="flex justify-between">
                  <span>Dimanche</span>
                  <span className="text-gray-500">Fermé</span>
                </div>
              </div>
            </div>

            {/* Address */}
            <div className="bg-[#151515] border border-white/5 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <MapPin className="w-5 h-5 text-red-400" />
                <h2 className="font-bold text-lg">Adresse</h2>
              </div>
              <div className="text-sm text-gray-300 space-y-1">
                <p className="text-white font-semibold">CAR SPARK IMPORT S.à r.l. — MYG Import</p>
                <p>8 Rue des Mérovingiens</p>
                <p>8070 Bertrange, Luxembourg</p>
                <p className="text-gray-500 text-xs mt-2">Uniquement sur rendez-vous · RCS B288405</p>
              </div>
            </div>
          </div>

          {/* ── RIGHT – Form ── */}
          <div className="bg-[#151515] border border-white/5 rounded-2xl p-8">
            {sent ? (
              <div role="status" className="flex flex-col items-center justify-center h-full text-center gap-4 py-12">
                <div className="text-5xl">✅</div>
                <h2 className="text-2xl font-bold">Message pris en charge</h2>
                <p className="text-gray-400">Le service d’envoi a accepté votre message. Cela ne garantit pas encore sa réception dans notre boîte mail. Si vous restez sans réponse, contactez-nous par téléphone ou WhatsApp.</p>
                <p className="text-xs text-gray-500 break-all">Référence : {reference}</p>
              </div>
            ) : (
              <>
                <h2 className="text-xl font-bold mb-6">Envoyer un message</h2>
                <form onSubmit={handleSubmit} aria-busy={sending} className="space-y-5">
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="contact-website">Laisser ce champ vide</label>
                    <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                  </div>
                  <div>
                    <label htmlFor="contact-name" className="block text-sm font-medium text-gray-400 mb-1.5">{t('contact.name')}</label>
                    <input
                      id="contact-name"
                      name="name"
                      type="text"
                      required
                      maxLength={120}
                      autoComplete="name"
                      readOnly={sending}
                      className="w-full bg-[#0d0d0d] border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-red-500 transition-colors"
                      placeholder="Votre nom"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-sm font-medium text-gray-400 mb-1.5">{t('contact.email')}</label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      readOnly={sending}
                      className="w-full bg-[#0d0d0d] border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-red-500 transition-colors"
                      placeholder="votre@email.com"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-message" className="block text-sm font-medium text-gray-400 mb-1.5">{t('contact.message')}</label>
                    <textarea
                      id="contact-message"
                      name="message"
                      rows={6}
                      required
                      minLength={10}
                      maxLength={5000}
                      readOnly={sending}
                      className="w-full bg-[#0d0d0d] border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-red-500 transition-colors resize-none"
                      placeholder="Décrivez votre projet ou votre question…"
                    />
                  </div>
                  {error && (
                    <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/30 p-4 text-sm text-red-200">
                      <p>{error}</p>
                      <p className="mt-2">
                        <a href="tel:+352661408330" className="underline">Téléphoner</a>
                        {' ou '}
                        <a href="https://wa.me/352661408330" target="_blank" rel="noopener noreferrer" className="underline">écrire sur WhatsApp</a>.
                      </p>
                      {!formReady && !sending && (
                        <button type="button" onClick={() => { setError(''); void prepareForm(); }} className="mt-2 underline">
                          Réessayer de préparer le formulaire
                        </button>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-gray-500">Message de 10 à 5 000 caractères. Une confirmation s’affichera uniquement après acceptation par le service d’envoi.</p>
                  <button
                    type="submit"
                    disabled={sending || !formReady}
                    className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 rounded-xl transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(220,38,38,0.15)] hover:shadow-[0_0_30px_rgba(220,38,38,0.3)]"
                  >
                    {sending ? 'Envoi en cours…' : !formReady && !error ? 'Préparation du formulaire…' : t('contact.send')}
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>
    </Layout>
  );
}
