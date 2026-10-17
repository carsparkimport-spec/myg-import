'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, ArrowUpRight, Check, Info, ShieldCheck } from 'lucide-react';
import {
  BELGIAN_SOURCES,
  calculateBelgianRegistration,
  type BelgianFuel,
  type BelgianInput,
  type BelgianRegion,
} from '@/lib/belgian-registration';
import type { BelgianVehiclePrefill } from '@/lib/belgian-vehicle-prefill';

type Props = { region: BelgianRegion; initialValues?: BelgianVehiclePrefill };
type FuelChoice = BelgianFuel | '';
type Reduction = 'none' | 'large' | 'single';

const FUEL_OPTIONS: { value: BelgianFuel; label: string }[] = [
  { value: 'essence', label: 'Essence' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'hybride-essence', label: 'Hybride essence / PHEV' },
  { value: 'hybride-diesel', label: 'Hybride diesel / PHEV' },
  { value: 'electrique', label: 'Électrique' },
  { value: 'hydrogene', label: 'Hydrogène' },
];

const money = (amount: number) =>
  new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' }).format(amount);

const numericValue = (value: string) => (value.trim() === '' ? Number.NaN : Number(value));

function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-[#263b35]">{label}</span>
        {children}
      </label>
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-[#687973]">{hint}</p>}
    </div>
  );
}

const controlClass =
  'min-h-11 w-full rounded-xl border border-[#d7e0da] bg-[#fffefa] px-3.5 py-2.5 text-[15px] text-[#18342b] shadow-[0_1px_2px_rgba(22,54,43,.03)] outline-none transition focus:border-[#36775a] focus:ring-4 focus:ring-[#36775a]/10 disabled:cursor-not-allowed disabled:bg-[#f1f3ef] disabled:text-[#87918b]';

export default function BelgianRegistrationCalculator({ region, initialValues = {} }: Props) {
  const [fuel, setFuel] = useState<FuelChoice>(initialValues.fuel ?? '');
  const [kw, setKw] = useState(initialValues.kw ?? '');
  const [fiscalHp, setFiscalHp] = useState(initialValues.fiscalHp ?? '');
  const [generalCo2, setGeneralCo2] = useState(initialValues.co2 ?? '');
  const [generalStandard, setGeneralStandard] = useState<'WLTP' | 'NEDC'>(initialValues.co2Standard ?? 'WLTP');
  const [walloonCo2, setWalloonCo2] = useState(initialValues.walloonHybridCo2 ?? '');
  const [walloonStandard, setWalloonStandard] = useState<'WLTP' | 'NEDC'>(initialValues.walloonHybridStandard ?? 'WLTP');
  const [mma, setMma] = useState(initialValues.mma ?? '');
  const [euro, setEuro] = useState(initialValues.euro ?? '');
  const [particleFilter, setParticleFilter] = useState(false);
  const [firstRegistration, setFirstRegistration] = useState(initialValues.firstRegistration ?? '');
  const [registration, setRegistration] = useState(() => new Date().toISOString().slice(0, 10));
  const [additionalCosts, setAdditionalCosts] = useState('0');
  const [reduction, setReduction] = useState<Reduction>('none');
  const [reductionConfirmed, setReductionConfirmed] = useState(false);

  const isElectric = fuel === 'electrique' || fuel === 'hydrogene';
  const isHybrid = fuel === 'hybride-essence' || fuel === 'hybride-diesel';
  // The Walloon non-weighted hybrid value must never reuse the ordinary stock CO2.
  const useWalloonCo2 = region === 'Wallonie' && isHybrid;
  const co2Standard = useWalloonCo2 ? walloonStandard : generalStandard;
  const setCo2Standard = useWalloonCo2 ? setWalloonStandard : setGeneralStandard;
  const isDiesel = fuel === 'diesel' || fuel === 'hybride-diesel';
  const needsKw = !isElectric || region === 'Wallonie';
  const needsHp = !isElectric;
  const needsCo2 = !isElectric && region !== 'Bruxelles';
  const needsMma = region === 'Wallonie';
  const needsEuro = !isElectric && region === 'Flandre';
  const isFlemishModern = firstRegistration !== '' && Number(firstRegistration.slice(0, 4)) >= 2021;
  const effectiveStandard = region === 'Flandre' ? (isFlemishModern ? 'WLTP' : 'NEDC') : co2Standard;
  const co2 = useWalloonCo2 ? walloonCo2
    : region === 'Flandre' && effectiveStandard !== generalStandard ? '' : generalCo2;
  const setCo2 = (value: string) => {
    if (useWalloonCo2) setWalloonCo2(value);
    else {
      setGeneralCo2(value);
      setGeneralStandard(effectiveStandard);
    }
  };

  const result = useMemo(() => {
    const input: BelgianInput = {
      region,
      fuel: fuel || 'essence',
      kw: numericValue(kw),
      fiscalHp: numericValue(fiscalHp),
      co2: numericValue(co2),
      co2Standard: effectiveStandard,
      mma: numericValue(mma),
      euro: euro === '' ? Number.NaN : Number(euro),
      particleFilter,
      firstRegistration,
      registration,
      familyReduction:
        region === 'Wallonie' && reductionConfirmed ? reduction : 'none',
      additionalCosts: additionalCosts.trim() === '' ? 0 : Number(additionalCosts),
    };
    const calculated = calculateBelgianRegistration(input);
    const errors = [...calculated.errors];
    if (!fuel) errors.unshift('Choisissez la motorisation du véhicule.');
    if (region === 'Wallonie' && reduction !== 'none' && !reductionConfirmed) {
      errors.push('Confirmez les conditions officielles pour activer la réduction familiale choisie.');
    }
    return { ...calculated, errors };
  }, [
    region,
    fuel,
    kw,
    fiscalHp,
    co2,
    effectiveStandard,
    mma,
    euro,
    particleFilter,
    firstRegistration,
    registration,
    reduction,
    reductionConfirmed,
    additionalCosts,
  ]);

  const hasErrors = result.errors.length > 0;
  const euroOptions = Array.from({ length: 7 }, (_, index) => index);
  const sources = BELGIAN_SOURCES[region];

  const handleFirstRegistration = (value: string) => {
    setFirstRegistration(value);
    // Changing the date must not relabel existing WLTP emissions as NEDC (or vice versa).
  };

  return (
    <section className="overflow-hidden rounded-[26px] border border-white/70 bg-[#fbfaf5] text-[#18342b] shadow-[0_20px_60px_rgba(10,31,23,.2)]">
      <div className="relative overflow-hidden bg-[#173e32] px-5 py-6 text-white sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-1 top-2 h-40 w-40 rounded-full border border-white/10" />
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[.16em] text-[#d8e7dc]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#c2d4a6]" />
              Estimation Belgique · {region}
            </div>
            <h2 className="text-2xl font-bold tracking-[-.035em] sm:text-[30px]">
              Préparez votre immatriculation
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#d7e2dc]">
              Une estimation transparente des taxes régionales, à partir des données de votre véhicule.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-white/[.07] px-3.5 py-2.5 text-xs text-[#e0e9e3]">
            <ShieldCheck size={16} strokeWidth={1.8} />
            Calcul local, sans engagement
          </div>
        </div>
      </div>

      <div className="space-y-7 px-4 py-5 sm:px-8 sm:py-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Motorisation">
            <select className={controlClass} value={fuel} onChange={(event) => setFuel(event.target.value as FuelChoice)}>
              <option value="">Sélectionner…</option>
              {FUEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <Field
            label="Date d’immatriculation en Belgique"
            hint="Les barèmes affichés couvrent la période du 1er juillet 2026 au 30 juin 2027."
          >
            <input
              className={controlClass}
              type="date"
              value={registration}
              onChange={(event) => setRegistration(event.target.value)}
            />
          </Field>
          <Field
            label="Date de première mise en circulation"
            hint="Pour un véhicule neuf, indiquez la date prévue de première circulation."
          >
            <input
              className={controlClass}
              type="date"
              value={firstRegistration}
              onChange={(event) => handleFirstRegistration(event.target.value)}
            />
          </Field>
        </div>

        <div className="h-px bg-[#e4e8e2]" />

        <div>
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#e8efe8] text-xs font-bold text-[#31664e]">01</span>
            <div>
              <h3 className="font-bold tracking-[-.02em]">Caractéristiques du véhicule</h3>
              <p className="text-xs text-[#738078]">Reprenez les données des documents du véhicule.</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {needsKw && (
              <Field
                label="Puissance P2 (kW)"
                hint={isHybrid ? 'Indiquez uniquement la puissance du moteur thermique.' : 'Valeur inscrite au champ P.2.'}
              >
                <input className={controlClass} type="number" min="1" step="1" inputMode="decimal" placeholder="Ex. 110" value={kw} onChange={(event) => setKw(event.target.value)} />
              </Field>
            )}
            {needsHp && (
              <Field
                label="CV fiscaux belges"
                hint={isHybrid ? 'Puissance fiscale belge du moteur thermique. Ne pas utiliser les CV français.' : 'Ne pas confondre avec les chevaux fiscaux français.'}
              >
                <input className={controlClass} type="number" min="1" max="50" step="1" inputMode="numeric" placeholder="Ex. 10" value={fiscalHp} onChange={(event) => setFiscalHp(event.target.value)} />
              </Field>
            )}
            {needsCo2 && (
              <>
                <Field
                  label="CO₂ (g/km)"
                  hint={region === 'Wallonie' && isHybrid ? 'Pour hybride rechargeable : valeur combinée SIMPLE non pondérée (point 49.4).' : 'Valeur combinée figurant sur le certificat de conformité.'}
                >
                  <input className={controlClass} type="number" min="1" step="1" inputMode="decimal" placeholder="Ex. 128" value={co2} onChange={(event) => setCo2(event.target.value)} />
                </Field>
                <Field label="Norme CO₂">
                  <select
                    className={controlClass}
                    value={effectiveStandard}
                    disabled={region === 'Flandre'}
                    onChange={(event) => setCo2Standard(event.target.value as 'WLTP' | 'NEDC')}
                  >
                    <option value="WLTP">WLTP</option>
                    <option value="NEDC">NEDC</option>
                  </select>
                  {region === 'Flandre' && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#687973]">
                      Déterminée automatiquement par la première circulation : WLTP dès 2021, NEDC avant 2021.
                    </p>
                  )}
                </Field>
              </>
            )}
            {needsMma && (
              <Field label="MMA F1 (kg)" hint="Masse maximale autorisée — champ F.1, pas le poids à vide.">
                <input className={controlClass} type="number" min="500" step="1" inputMode="numeric" placeholder="Ex. 2 100" value={mma} onChange={(event) => setMma(event.target.value)} />
              </Field>
            )}
            {needsEuro && (
              <Field label="Norme Euro">
                <select className={controlClass} value={euro} onChange={(event) => setEuro(event.target.value)}>
                  <option value="">Sélectionner…</option>
                  {euroOptions.map((value) => <option key={value} value={value}>Euro {value}</option>)}
                </select>
              </Field>
            )}
            {needsEuro && isDiesel && (euro === '3' || euro === '4') && (
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d7e0da] bg-white px-3.5 py-2 text-sm text-[#354941] sm:col-span-2 lg:col-span-1">
                <input
                  type="checkbox"
                  checked={particleFilter}
                  onChange={(event) => setParticleFilter(event.target.checked)}
                  className="h-4 w-4 accent-[#31664e]"
                />
                Équipé d’un filtre à particules
              </label>
            )}
          </div>
          {isElectric && (
            <div className="mt-4 flex gap-2.5 rounded-xl border border-[#dbe6dc] bg-[#f0f5ef] px-4 py-3 text-sm leading-relaxed text-[#496154]">
              <Info className="mt-0.5 shrink-0 text-[#5e836d]" size={17} />
              <p>
                Aucun champ CO₂, CV fiscaux ou norme Euro n’est requis pour ce type de motorisation
                {region === 'Wallonie' ? ' ; la Wallonie demande toutefois P2 et MMA F1.' : '.'}
                 {region === 'Bruxelles' && fuel === 'hydrogene' ? ' Le régime hydrogène doit être confirmé auprès de Bruxelles Fiscalité ; aucun montant automatique n’est proposé.' : ''}
              </p>
            </div>
          )}
        </div>

        {region === 'Wallonie' && (
          <>
            <div className="h-px bg-[#e4e8e2]" />
            <div>
              <div className="mb-4 flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#e8efe8] text-xs font-bold text-[#31664e]">02</span>
                <div>
                  <h3 className="font-bold tracking-[-.02em]">Réduction familiale (facultative)</h3>
                  <p className="text-xs text-[#738078]">Non cumulable. À activer uniquement si toutes les conditions officielles sont réunies.</p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                <Field label="Type de réduction">
                  <select
                    className={controlClass}
                    value={reduction}
                    onChange={(event) => {
                      setReduction(event.target.value as Reduction);
                      setReductionConfirmed(false);
                    }}
                  >
                    <option value="none">Aucune réduction</option>
                    <option value="large">Famille nombreuse</option>
                    <option value="single">Famille monoparentale</option>
                  </select>
                </Field>
                {reduction !== 'none' && (
                  <div className="rounded-xl border border-[#e7ddc8] bg-[#faf6ec] p-3.5">
                    <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-[#514632]">
                      <input
                        type="checkbox"
                        checked={reductionConfirmed}
                        onChange={(event) => setReductionConfirmed(event.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#31664e]"
                      />
                      <span>
                        Je confirme avoir vérifié toutes les conditions officielles : réductions non cumulables et limitées à un véhicule par ménage.
                        {reduction === 'large' && ' Pour famille nombreuse, au moins 3 enfants à charge et MMA entre 1 839 et 2 749 kg.'}
                        {reduction === 'single' && ' Pour famille monoparentale, les conditions officielles de ménage et de revenus s’appliquent.'}
                      </span>
                    </label>
                    {reduction === 'single' && (
                      <a
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#35684f] underline decoration-[#91ad98] underline-offset-2 hover:text-[#173e32]"
                        href={BELGIAN_SOURCES.Wallonie.find(source => source.url.includes('reductions-TMC'))?.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Vérifier les conditions auprès du SPW <ArrowUpRight size={13} />
                      </a>
                    )}
                    {reduction === 'large' && (
                      <a
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#35684f] underline underline-offset-2"
                        href={BELGIAN_SOURCES.Wallonie.find(source => source.url.includes('reductions-TMC'))?.url}
                        target="_blank"
                        rel="noreferrer"
                      >Vérifier toutes les conditions auprès du SPW <ArrowUpRight size={13} /></a>
                    )}
                    {!reductionConfirmed && (
                      <p className="mt-2 text-xs text-[#786c51]">La réduction reste inactive tant que cette confirmation n’est pas cochée.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        <div className="h-px bg-[#e4e8e2]" />

        <Field
          label="Frais complémentaires manuels (€)"
          hint="Facultatif : plaques, contrôle, homologation… Aucun frais n’est estimé automatiquement."
        >
          <div className="relative max-w-sm">
            <input className={`${controlClass} pr-12`} type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" value={additionalCosts} onChange={(event) => setAdditionalCosts(event.target.value)} />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#819087]">€</span>
          </div>
        </Field>

        <section aria-live="polite" className="overflow-hidden rounded-2xl border border-[#dce4dc] bg-white">
          <div className="flex flex-col gap-2 border-b border-[#e7ece7] bg-[#f4f6f1] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.13em] text-[#718078]">Votre estimation</p>
              <p className="mt-1 text-sm text-[#506158]">Barèmes du 01/07/2026 au 30/06/2027</p>
            </div>
            <span className="w-fit rounded-full border border-[#d5dfd6] bg-white px-3 py-1 text-xs font-semibold text-[#557061]">{region}</span>
          </div>
          {hasErrors ? (
            <div className="p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#784b37]">
                <AlertCircle size={17} />
                Complétez ou corrigez les informations
              </div>
              <ul className="space-y-2">
                {result.errors.map((error, index) => (
                  <li key={`${index}-${error}`} className="flex gap-2 text-sm leading-relaxed text-[#625b51]">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#b17a50]" />
                    {error}
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-[#ece8df] pt-3 text-xs leading-relaxed text-[#77746c]">
                Les montants ne sont pas affichés tant que les données nécessaires au calcul ne sont pas valides.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-px bg-[#e8ece7] sm:grid-cols-2">
                <div className="bg-white p-4 sm:p-5">
                  <p className="text-sm font-semibold text-[#52645a]">TMC / BIV · paiement unique</p>
                  <p className="mt-1 text-2xl font-bold tracking-[-.04em] text-[#183e31]">{money(result.registrationTax)}</p>
                  {result.reduction > 0 && <p className="mt-1 text-xs text-[#477454]">Réduction appliquée : {money(result.reduction)}</p>}
                </div>
                <div className="bg-white p-4 sm:p-5">
                  <p className="text-sm font-semibold text-[#52645a]">Frais complémentaires saisis</p>
                  <p className="mt-1 text-2xl font-bold tracking-[-.04em] text-[#183e31]">{money(result.initialCost - result.registrationTax)}</p>
                </div>
                <div className="bg-white p-4 sm:p-5">
                  <p className="text-sm font-semibold text-[#52645a]">Coût initial · hors taxe annuelle</p>
                  <p className="mt-1 text-2xl font-bold tracking-[-.04em] text-[#183e31]">{money(result.initialCost)}</p>
                </div>
                <div className="bg-white p-4 sm:p-5">
                  <p className="text-sm font-semibold text-[#52645a]">Taxe de circulation annuelle</p>
                  <p className="mt-1 text-2xl font-bold tracking-[-.04em] text-[#183e31]">{money(result.annualTax)}</p>
                </div>
              </div>
              <div className="flex flex-col gap-1 bg-[#173e32] px-4 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#cad9ce]">Budget de la première année</p>
                  <p className="text-xs text-[#c1d0c5]">Coût initial + taxe de circulation annuelle</p>
                </div>
                <p className="text-[28px] font-bold tracking-[-.04em]">{money(result.firstYearCost)}</p>
              </div>
              <div className="px-4 py-4 sm:px-5">
                <div className="flex gap-2.5 text-sm leading-relaxed text-[#526159]">
                  <Check className="mt-0.5 shrink-0 text-[#5c886b]" size={17} />
                  <p>{result.explanation}</p>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="rounded-xl border border-[#e1e6df] bg-[#f4f5ef] p-4 sm:p-5">
          <div className="flex gap-2.5">
            <Info className="mt-0.5 shrink-0 text-[#668071]" size={17} />
            <div className="space-y-2 text-xs leading-relaxed text-[#59675e]">
              <p className="font-semibold text-[#344a3f]">Périmètre et limites de l’estimation</p>
              <p>
                Estimation indicative destinée aux particuliers, hors leasing. GPL, CNG, véhicules ancêtres,
                régimes spéciaux et exonérations ne sont pas traités. Les montants sont indicatifs, sans valeur
                contractuelle ; confirmez toujours le montant auprès de l’administration régionale.
              </p>
              <p>
                TVA, prix du véhicule, assurance et transport ne sont pas inclus. {region === 'Wallonie' && 'Pour un hybride, le calcul CO₂ utilise la valeur combinée SIMPLE non pondérée (point 49.4).'}
                {region === 'Bruxelles' && fuel === 'hydrogene' && 'Pour l’hydrogène, aucun calcul n’est proposé sans confirmation de Bruxelles Fiscalité.'}
              </p>
            </div>
          </div>
          <div className="mt-4 border-t border-[#e0e4dc] pt-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#77847b]">Sources officielles · {region}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {sources.map((source) => (
                <a
                  key={source.url}
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#35684f] underline decoration-[#a7baaa] underline-offset-2 transition hover:text-[#183e31]"
                >
                  {source.label}<ArrowUpRight size={12} />
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
