import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import PhotoOrganizer from './PhotoOrganizer';

export const metadata: Metadata = { title: 'Ordre des photos', robots: { index: false, follow: false } };

// Outil local : absent du site publié.
export default function AdminPhotosPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <PhotoOrganizer />;
}
