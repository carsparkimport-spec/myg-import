'use client';

import Layout from '@/components/Layout';
import BelgianRegistrationCalculator from '@/components/BelgianRegistrationCalculator';
import type { BelgianRegion } from '@/lib/belgian-registration';
import { FR_REGION_DATA, FR_VALID_FROM, FR_VALID_UNTIL, calculateFrenchRegistration, type FrenchInput, type FrenchMotor } from '@/lib/french-registration';
import { getBelgianVehiclePrefill, type BelgianVehiclePrefill } from '@/lib/belgian-vehicle-prefill';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';

type Country = 'France' | 'Belgique';

function Simulator() {
  const vehicleId = useSearchParams().get('vehicle');
  const [stockVehicle, setStockVehicle] = useState<{
    id: string; name: string; values: BelgianVehiclePrefill;
  } | null>(null);
  const [stockError, setStockError] = useState('');
  const [country, setCountry] = useState<Country>(vehicleId ? 'Belgique' : 'France');
  const loadingVehicle = Boolean(vehicleId && stockVehicle?.id !== vehicleId && !stockError);

  useEffect(() => {
    setStockVehicle(null);
    setStockError('');
    if (!vehicleId) return;
    setCountry('Belgique');
    const controller = new AbortController();
    async function loadVehicle() {
      try {
        const response = await fetch('/api/vehicles', { signal: controller.signal });
        if (!response.ok) throw new Error('stock');
        const vehicles: { id: string; make: string; model: string; fuel?: unknown; details?: unknown }[] = await response.json();
        if (controller.signal.aborted) return;
        const vehicle = vehicles.find((item) => item.id === vehicleId);
        if (!vehicle) {
          setStockError('Cette annonce n’est plus disponible. Vous pouvez compléter le simulateur manuellement.');
          return;
        }
        setStockVehicle({
          id: vehicle.id,
          name: `${vehicle.make} ${vehicle.model}`,
          values: getBelgianVehiclePrefill(vehicle),
        });
      } catch {
        if (!controller.signal.aborted) {
          setStockError('Impossible de charger les caractéristiques de l’annonce. Vous pouvez compléter le simulateur manuellement.');
        }
      }
    }
    void loadVehicle();
    return () => controller.abort();
  }, [vehicleId]);
  // France inputs
  const [firstRegistration, setFirstRegistration] = useState(() => new Date().toISOString().slice(0,10));
  const [registration, setRegistration] = useState(() => new Date().toISOString().slice(0,10));
  const [co2Standard, setCo2Standard] = useState<FrenchInput['co2Standard']>('WLTP');
  const [region, setRegion] = useState<string>('Île‑de‑France');
  const [department, setDepartment] = useState<string>('75'); // affichage, ne change pas le taux
  const [cv, setCv] = useState<number>(7); // chevaux fiscaux
  const [co2, setCo2] = useState<number>(135); // g/km WLTP
  const [weightKg, setWeightKg] = useState<number>(1500); // masse en ordre de marche (kg)
  const [motor, setMotor] = useState<FrenchMotor>('Thermique');
  const [phevLongRange, setPhevLongRange] = useState(false);
  const [familyChildren, setFamilyChildren] = useState(3);
  const [isLargeFamily, setIsLargeFamily] = useState<boolean>(false); // ≥3 enfants (conditions légales)
  const [isDisabledExemption, setIsDisabledExemption] = useState<boolean>(false); // Exonérations handicap/TPMR

  const [beRegion, setBeRegion] = useState<BelgianRegion>('Wallonie');

  const frChevalRate = FR_REGION_DATA[region].rate;
  const frResult = calculateFrenchRegistration({
    firstRegistration, registration, region, cv, co2, weightKg, motor, phevLongRange, co2Standard,
    familyChildren: isLargeFamily ? familyChildren : 0, disabled: isDisabledExemption,
  });
  const malusYear = frResult.ok ? frResult.scheduleYear : null;
  const money = (value: number | undefined) => value === undefined ? 'Non calculable' : value.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

  return (
    <Layout mainClassName="bg-transparent">
      <div className="absolute inset-0 -z-10 bg-cover bg-center" style={{ backgroundImage: "url('/images/backgrounds/Immat.webp')" }} />
      <div className="absolute inset-0 -z-10 bg-black/25" />
      <div className="container mx-auto px-4 py-10 max-w-4xl text-white">
        <div className="mx-auto max-w-2xl text-center mb-8">
          <div className="inline-block bg-white/85 backdrop-blur-sm rounded-xl px-6 py-5 ring-1 ring-black/10 shadow-lg text-center">
            <h1 className="text-3xl md:text-4xl font-bold text-black mb-2 leading-snug">Simulateur de coût (EU)</h1>
            <p className="text-black/80 leading-relaxed">
              Estimez les frais d’immatriculation en France ou les taxes régionales en Belgique.
              Données indicatives, à confirmer auprès de l’administration compétente.
            </p>
          </div>
        </div>

        {country === 'France' && (
          <div className="mx-auto max-w-3xl mb-6">
            <div className="rounded-2xl bg-white text-black p-5 border border-gray-300 shadow-xl">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-sm text-gray-700">Total estimé</div>
                  <div className="text-3xl md:text-4xl font-extrabold tracking-tight">{money(frResult.ok ? frResult.total : undefined)}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="text-xs px-2 py-1 rounded-full bg-gray-100 ring-1 ring-gray-200">Malus {malusYear ?? 'exonéré / hors périmètre'}</span>
                  <span className="text-xs px-2 py-1 rounded-full bg-gray-100 ring-1 ring-gray-200">{region}</span>
                  <span className="text-xs px-2 py-1 rounded-full bg-gray-100 ring-1 ring-gray-200">Dept {department}</span>
                </div>
              </div>
              <div className="mt-3 text-xs text-gray-600">
                Inclus: taxe régionale, taxes fixes, malus CO₂ et taxe au poids.
                <p className="mt-1">Tarifs régionaux : du 01/04/2026 au 31/12/2026. Sources vérifiées le 17/10/2026. Barème malus déterminé par la première immatriculation.</p>
                {!frResult.ok && <ul role="alert" className="mt-2 text-red-800">{frResult.errors.map(error => <li key={error}>{error}</li>)}</ul>}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white/5 backdrop-blur rounded-2xl ring-1 ring-white/20 p-5">
          <h2 className="text-xl md:text-2xl font-bold text-white/95 mb-4"><span aria-hidden="true" className="mr-2">🌍</span>1. Pays et barème</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="simulator-country" className="block text-sm mb-1 text-gray-100 font-medium">Pays</label>
              <select id="simulator-country" value={country} onChange={(e) => setCountry(e.target.value as Country)} className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600">
                <option>France</option>
                <option>Belgique</option>
              </select>
            </div>
            {country === 'France' && (
              <div>
                <label htmlFor="fr-registration" className="block text-sm mb-1 text-gray-100 font-medium">Immatriculation prévue en France</label>
                <input id="fr-registration" type="date" min={FR_VALID_FROM} max={FR_VALID_UNTIL} value={registration} onChange={e => setRegistration(e.target.value)} className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300" />
              </div>
            )}
            {country === 'France' && (
              <>
                <div>
                  <label className="block text-sm mb-1 text-gray-100 font-medium">Région</label>
                  <select
                    value={region}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRegion(next);
                      const firstDept = FR_REGION_DATA[next]?.departments?.[0] ?? '';
                      setDepartment(firstDept);
                    }}
                    className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600"
                  >
                    {Object.keys(FR_REGION_DATA).map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm mb-1 text-gray-100 font-medium">Département</label>
                  <select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600">
                    {(FR_REGION_DATA[region]?.departments ?? []).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
            {country === 'Belgique' && (
              <div>
                <label htmlFor="simulator-be-region" className="block text-sm mb-1 text-gray-100 font-medium">Région de résidence (Belgique)</label>
                <select id="simulator-be-region" value={beRegion} onChange={(e) => setBeRegion(e.target.value as BelgianRegion)} className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600">
                  <option>Wallonie</option>
                  <option>Flandre</option>
                  <option>Bruxelles</option>
                </select>
              </div>
            )}
          </div>

          {country === 'France' && (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
              <h3 className="md:col-span-3 text-lg md:text-xl font-bold text-white/95"><span aria-hidden="true" className="mr-2">🚗</span>2. Calcul France — malus {malusYear ?? 'exonéré / hors périmètre'}</h3>
              <div className="md:col-span-3">
                <label htmlFor="fr-first-registration" className="block text-sm mb-1 text-gray-100 font-medium">Première immatriculation (à l’étranger pour un import)</label>
                <input id="fr-first-registration" type="date" max={registration} value={firstRegistration} onChange={e => setFirstRegistration(e.target.value)} className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300" />
                <p className="text-xs mt-1">Voitures particulières réceptionnées UE, CO₂ WLTP, première immatriculation 2021–2026. Avant 2015 : malus nul. Pour 2015–2020, NEDC, absence de réception UE ou véhicule transformé, utilisez le simulateur officiel ci-dessous.</p>
                {frResult.ok && <p className="text-xs mt-1">Ancienneté : {frResult.months} mois (mois commencé compris) · Décote import : {frResult.depreciation} % sur les malus. Le plafond cumulé dépend du barème d’origine.</p>}
              </div>
              <div>
                <label htmlFor="fr-standard" className="block text-sm mb-1 text-gray-100 font-medium">Réception et norme CO₂</label>
                <select id="fr-standard" value={co2Standard} onChange={e => setCo2Standard(e.target.value as FrenchInput['co2Standard'])} className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300">
                  <option value="WLTP">Réception UE · WLTP</option>
                  <option value="NEDC">Réception UE · NEDC (non couvert)</option>
                  <option value="non-UE">Sans réception UE (non couvert)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm mb-1 text-gray-100 font-medium">Motorisation</label>
                <select
                  value={motor}
                  onChange={(e) => setMotor(e.target.value as typeof motor)}
                  className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600"
                >
                  <option>Thermique</option>
                  <option>Hybride non rechargeable</option>
                  <option>Hybride rechargeable (PHEV)</option>
                  <option>Électrique/Hydrogène</option>
                  <option>Flex‑fuel E85</option>
                </select>
                {motor === 'Hybride rechargeable (PHEV)' && <label className="mt-2 flex gap-2 text-xs"><input type="checkbox" checked={phevLongRange} onChange={e => setPhevLongRange(e.target.checked)} />Autonomie électrique urbaine homologuée strictement supérieure à 50 km</label>}
              </div>
              <div>
                <label className="block text-sm mb-1 text-gray-100 font-medium">Chevaux fiscaux (CV)</label>
                <input
                  type="number"
                  min={1}
                  value={cv}
                  onChange={(e) => setCv(Number(e.target.value) || 0)}
                  className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600"
                />
                <div className="text-xs text-gray-200 mt-1">Taux régional: {frChevalRate.toFixed(2)} € / CV</div>
              </div>
              <div className="md:col-span-1">
                <label className="block text-sm mb-1 text-gray-100 font-medium">Émissions CO₂ (g/km WLTP)</label>
                <input
                  type="number"
                  min={0}
                  value={co2}
                  onChange={(e) => setCo2(Number(e.target.value) || 0)}
                  className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600"
                />
              </div>
              <div>
                <label className="block text-sm mb-1 text-gray-100 font-medium">Poids (kg — masse en ordre de marche)</label>
                <input
                  type="number"
                  min={0}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 0)}
                  className="w-full rounded-lg px-3 py-2 bg-white text-black border border-gray-300 focus:outline-none focus:ring-2 focus:ring-green-600"
                />
                <div className="text-xs text-gray-200 mt-1">Masse case G. Barème progressif dès 1 500 kg en 2026, 1 600 kg en 2024–2025, 1 800 kg en 2022–2023. Pas de taxe masse avant 2022.</div>
              </div>
              <div className="md:col-span-3">
                <fieldset className="rounded-lg border border-white/30 p-3">
                  <legend className="text-sm text-gray-100 font-medium px-1">Abattements / Exonérations</legend>
                  <div className="flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 text-sm text-gray-100">
                      <input type="checkbox" checked={isLargeFamily} onChange={(e) => setIsLargeFamily(e.target.checked)} />
                      Famille nombreuse (≥ 3 enfants)
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm text-gray-100">
                      <input type="checkbox" checked={isDisabledExemption} onChange={(e) => setIsDisabledExemption(e.target.checked)} />
                      Exonération handicap / TPMR
                    </label>
                  </div>
                  <div className="text-[11px] text-gray-300 mt-2">
                    E85 : -40 % des émissions si ≤ 250 g/km, pas du montant. Hybrides : abattement masse selon l’année et l’autonomie (PHEV éligible : 200 kg dans la limite de 15 % depuis 2025). Familles : -20 g et -200 kg par enfant, sur remboursement uniquement, sous conditions (notamment véhicule ≥ 5 places et délai entre demandes). Électrique/hydrogène et handicap : exonération des malus, pas automatiquement de la taxe régionale.
                  </div>
                  {isLargeFamily && <label className="mt-3 block text-sm">Nombre d’enfants à charge <input aria-label="Nombre d’enfants à charge" type="number" min={3} step={1} value={familyChildren} onChange={e => setFamilyChildren(Number(e.target.value))} className="ml-2 w-20 rounded bg-white p-2 text-black" /></label>}
                </fieldset>
              </div>
              <div className="flex items-end">
                <div className="w-full rounded-lg bg-white text-black p-3 border border-gray-300 shadow-md">
                  <div className="text-sm text-gray-700">Total estimé carte grise + malus + taxe poids</div>
                  <div className="text-2xl font-extrabold">{money(frResult.ok ? frResult.total : undefined)}</div>
                </div>
              </div>
            </div>
          )}

          {country === 'Belgique' && (
            <div className="mt-6">
              {loadingVehicle ? (
                <p role="status" className="rounded-xl bg-white/10 p-4 text-white">Chargement des caractéristiques de l’annonce…</p>
              ) : (
                <>
                  {stockError && <p role="alert" className="mb-4 rounded-xl bg-white/10 p-4 text-white">{stockError}</p>}
                  {stockVehicle?.id === vehicleId && stockVehicle && (
                    <div className="mb-4 rounded-xl bg-white/10 p-4 text-sm text-white">
                      <p className="font-semibold">Simulation pour {stockVehicle.name}</p>
                      <p className="mt-1">Seules les données connues et compatibles ont été reprises. Vérifiez-les sur les documents du véhicule et complétez les champs manquants, notamment les CV belges, la MMA F1 et le CO₂ combiné simple non pondéré pour un PHEV en Wallonie. Aucune conversion des CV français n’est effectuée.</p>
                      <Link className="mt-2 inline-block underline" href={`/eu/voiture/${encodeURIComponent(stockVehicle.id)}`}>Retour à l’annonce</Link>
                    </div>
                  )}
                  <BelgianRegistrationCalculator
                    key={vehicleId ?? 'manual'}
                    region={beRegion}
                    initialValues={stockVehicle?.id === vehicleId ? stockVehicle?.values : undefined}
                  />
                </>
              )}
            </div>
          )}

          {country === 'France' && (
            <div className="mt-8">
              <h3 className="text-lg md:text-xl font-bold text-white/95 mb-3"><span aria-hidden="true" className="mr-2">📊</span>3. Résultats</h3>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="rounded-lg bg-white text-black p-4 border border-gray-300 shadow-md">
                <div className="font-semibold mb-1">Taxe régionale</div>
                <div className="text-2xl font-extrabold">{money(frResult.ok ? frResult.regional : undefined)}</div>
              </div>
              <div className="rounded-lg bg-white text-black p-4 border border-gray-300 shadow-md">
                <div className="font-semibold mb-1">Taxes fixes</div>
                <div className="text-sm text-gray-700">Gestion 11,00 € + Acheminement 2,76 €</div>
                <div className="text-2xl font-extrabold">{money(frResult.ok ? frResult.fixed : undefined)}</div>
              </div>
              <div className="rounded-lg bg-white text-black p-4 border border-gray-300 shadow-md">
                <div className="font-semibold mb-1">Malus CO₂</div>
                <div className="text-sm text-gray-700">Barème d’origine {malusYear ?? 'exonération / non couvert'}, décote appliquée.</div>
                <div className="text-2xl font-extrabold">{money(frResult.ok ? frResult.co2 : undefined)}</div>
              </div>
              <div className="rounded-lg bg-white text-black p-4 border border-gray-300 shadow-md">
                <div className="font-semibold mb-1">Taxe au poids</div>
                <div className="text-sm text-gray-700">Après décote et plafonnement cumulé CO₂ + masse.</div>
                <div className="text-2xl font-extrabold">{money(frResult.ok ? frResult.weight : undefined)}</div>
              </div>
              </div>
              {frResult.ok && isLargeFamily && <div className="mt-4 rounded-lg bg-white p-4 text-black">
                <p>Remboursement famille nombreuse estimé : <strong>{money(frResult.refund)}</strong>.</p>
                <p>Coût après remboursement : <strong>{money(frResult.afterRefund)}</strong>. Le total à payer à l’immatriculation reste {money(frResult.total)}. L’administration vérifie l’éligibilité.</p>
              </div>}
            </div>
          )}

          {country === 'France' && <div className="mt-6 text-xs text-gray-200">
            Estimation hors homologation, contrôle technique, douane, TVA et prestations. Taxes fixes : 11 € + 2,76 €. Taxe régionale arrondie à l’euro ; demi-tarif pour les voitures de plus de 10 ans ; réduction électrique/hydrogène de 50 % en Hauts-de-France sur la période couverte. Barèmes malus 2026 : du 01/01 au 31/12/2026 ; pour un import, barème à la première immatriculation (2024 jusqu’au 28/02/2025, puis 2025 dès le 01/03/2025). Aucun barème 2027 n’est présumé.
            <p className="mt-2">Sources officielles vérifiées le 17/10/2026 : <a className="underline" href="https://www.service-public.gouv.fr/particuliers/actualites/A18021" target="_blank" rel="noopener noreferrer">tarifs régionaux</a> · <a className="underline" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F35947" target="_blank" rel="noopener noreferrer">malus CO₂ et décote</a> · <a className="underline" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F35950" target="_blank" rel="noopener noreferrer">malus masse</a> · <a className="underline" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F35951" target="_blank" rel="noopener noreferrer">familles nombreuses</a> · <a className="underline" href="https://www.service-public.gouv.fr/simulateur/calcul/cout-certificat-immatriculation" target="_blank" rel="noopener noreferrer">simulateur officiel (autres cas)</a>.</p>
          </div>}
        </div>
      </div>
    </Layout>
  );
}

export default function SimulateurEUPage() {
  return (
    <Suspense fallback={<Layout><p className="px-6 py-28 text-white" role="status">Chargement du simulateur…</p></Layout>}>
      <Simulator />
    </Suspense>
  );
}



