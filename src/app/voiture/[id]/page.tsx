import type { Metadata } from 'next';
import Layout from '@/components/Layout';
import VehicleDetailPage from '@/components/VehicleDetailPage';
import { notFound } from 'next/navigation';
import { getAllVehicles } from '@/lib/vehicles';
import JsonLd from '@/components/JsonLd';
import { ORGANIZATION_ID, abs, vehiclePath } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface Vehicle {
  id: string;
  make: string;
  model: string;
  year: number | null;
  mileage: number | null;
  transmission: string;
  fuel?: string;
  price: number | null;
  priceNote?: string;
  description: string;
  images: string[];
  status?: string;
  details?: Record<string, string | number | boolean | null | undefined>;
  [key: string]: unknown;
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }
): Promise<Metadata> {
  const { id } = await params;
  const vehicles: Vehicle[] = getAllVehicles() as unknown as Vehicle[];
  const vehicle = vehicles.find(v => v.id === id);

  if (!vehicle) {
    return { title: 'Véhicule introuvable' };
  }

  const title = `${vehicle.make} ${vehicle.model}${vehicle.year != null ? ` (${vehicle.year})` : ''}${vehicle.price != null ? ` – ${vehicle.price.toLocaleString('fr-LU')} € TTC` : ''}${vehicle.status === 'Vendu' ? ' – Vendu' : ''}`;
  const description = vehicle.description;
  const image = vehicle.images?.[0];

  return {
    title,
    description,
    // La même fiche existe sous /voiture, /eu/voiture et /jp/voiture : une seule adresse de référence.
    alternates: { canonical: vehiclePath(vehicle) },
    keywords: [
      vehicle.make,
      vehicle.model,
      `${vehicle.make} ${vehicle.model} occasion`,
      `${vehicle.make} ${vehicle.model} luxembourg`,
      'import voiture luxembourg',
      'MYG Import',
    ],
    openGraph: {
      title: `${title} | MYG Import`,
      description,
      type: 'website',
      ...(image ? { images: [{ url: image, alt: `${vehicle.make} ${vehicle.model}` }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | MYG Import`,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vehicles: Vehicle[] = getAllVehicles() as unknown as Vehicle[];
  const vehicle = vehicles.find(v => v.id === id);

  if (!vehicle) notFound();

  return (
    <Layout>
      <JsonLd data={vehicleJsonLd(vehicle)} />
      <VehicleDetailPage vehicle={vehicle} />
    </Layout>
  );
}

// Données structurées schema.org : Google comprend que la fiche est une voiture à vendre, avec son prix.
function vehicleJsonLd(v: Vehicle) {
  const url = abs(vehiclePath(v));
  const name = `${v.make} ${v.model}`;
  // Le stock est surtout composé de véhicules neufs : moins de 1 000 km = neuf.
  const isNew = v.mileage == null || v.mileage < 1000;
  const condition = `https://schema.org/${isNew ? 'NewCondition' : 'UsedCondition'}`;
  const colors = Array.isArray(v.colors) ? (v.colors as string[]) : [];
  return {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name,
    url,
    brand: { '@type': 'Brand', name: v.make },
    model: v.model,
    description: v.description,
    image: (v.images ?? []).slice(0, 8).map(abs),
    itemCondition: condition,
    ...(v.year != null ? { vehicleModelDate: String(v.year) } : {}),
    ...(v.fuel ? { fuelType: v.fuel } : {}),
    ...(v.transmission ? { vehicleTransmission: v.transmission } : {}),
    ...(colors[0] ? { color: colors[0] } : {}),
    ...(v.mileage != null && v.mileage > 0
      ? { mileageFromOdometer: { '@type': 'QuantitativeValue', value: v.mileage, unitCode: 'KMT' } }
      : {}),
    ...(v.price != null
      ? {
          offers: {
            '@type': 'Offer',
            url,
            price: v.price,
            priceCurrency: 'EUR',
            itemCondition: condition,
            availability: `https://schema.org/${v.status === 'Vendu' ? 'SoldOut' : 'InStock'}`,
            seller: { '@id': ORGANIZATION_ID },
          },
        }
      : {}),
  };
}
