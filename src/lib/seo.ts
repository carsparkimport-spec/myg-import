import type { Metadata } from 'next';
import { BRANDS } from '@/data/brands';
import { getVisibleVehicles, type SiteVehicle } from '@/lib/vehicles';

// Réglages SEO communs : adresse du site, fiche entreprise (schema.org), URL canoniques.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://myg-import.com';
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;

export const abs = (path: string) => (/^https?:\/\//.test(path) ? path : `${SITE_URL}${encodeURI(path)}`);

/** Fiche entreprise affichée à Google (données structurées schema.org AutoDealer). */
export const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'AutoDealer',
  '@id': ORGANIZATION_ID,
  name: 'MYG Import',
  legalName: 'CAR SPARK IMPORT S.à r.l.',
  url: SITE_URL,
  logo: abs('/images/backgrounds/Logo MYG.png'),
  image: abs('/images/og/og-default.jpg'),
  description:
    "Vendeur importateur de véhicules neufs toutes marques depuis toute l'Europe, pour les clients au Luxembourg, en France et en Belgique.",
  email: 'contact@myg-import.com',
  telephone: '+352661408330',
  address: {
    '@type': 'PostalAddress',
    streetAddress: '8 Rue des Mérovingiens',
    postalCode: '8070',
    addressLocality: 'Bertrange',
    addressCountry: 'LU',
  },
  areaServed: [
    { '@type': 'Country', name: 'Luxembourg' },
    { '@type': 'Country', name: 'France' },
    { '@type': 'Country', name: 'Belgique' },
  ],
  sameAs: ['https://instagram.com/mygimportluxembourg'],
};

/** Adresse de référence d'une fiche véhicule (la même fiche existe sous /voiture, /eu/voiture et /jp/voiture). */
export function vehiclePath(v: Pick<SiteVehicle, 'id'> & { origin?: unknown }): string {
  return `${v.origin === 'Japon' ? '/jp' : '/eu'}/voiture/${v.id}`;
}

/** Données réduites pour les cartes du stock, rendues côté serveur pour que Google voie les annonces. */
export type StockCard = {
  id: string; make: string; model: string; baseModel?: string; trim?: string;
  year: number | null; mileage: number | null; transmission: string; fuel?: string;
  price: number | null; images: string[]; status?: string; origin?: string;
};

export function getStockCards(): StockCard[] {
  return getVisibleVehicles().map(v => ({
    id: v.id,
    make: v.make,
    model: v.model,
    baseModel: v.baseModel as string | undefined,
    trim: v.trim as string | undefined,
    year: (v.year as number | null) ?? null,
    mileage: (v.mileage as number | null) ?? null,
    transmission: (v.transmission as string) ?? '',
    fuel: v.fuel as string | undefined,
    price: (v.price as number | null) ?? null,
    images: Array.isArray(v.images) ? (v.images as string[]).slice(0, 1) : [],
    status: v.status as string | undefined,
    origin: v.origin as string | undefined,
  }));
}

/** Titre, description et adresse canonique des pages marque (/stock/[marque] et ses copies /eu et /jp). */
export async function brandMetadata({ params }: { params: Promise<{ make: string }> }): Promise<Metadata> {
  const { make } = await params;
  const brand = BRANDS.find(b => b.slug === make);
  const canonical = `/eu/stock/${make}`;
  if (!brand) return { alternates: { canonical } };
  return {
    title: { absolute: `${brand.name} neuve — Stock et import toutes versions | MYG Import` },
    description:
      `Achetez votre ${brand.name} neuve moins chère avec MYG Import : véhicules en stock et sur commande, ` +
      `importés d'Europe et livrés au Luxembourg, en France et en Belgique. Devis gratuit.`,
    alternates: { canonical },
  };
}
