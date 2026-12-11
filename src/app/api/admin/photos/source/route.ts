import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { inboxFile, isDev } from '@/lib/admin-photos';

// Sert une miniature d'une photo de photos-a-traiter/ (outil local uniquement).
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!isDev()) return NextResponse.json({ error: 'Disponible uniquement en développement' }, { status: 403 });
  const f = new URL(req.url).searchParams.get('f') ?? '';
  const file = inboxFile(f);
  if (!file) return NextResponse.json({ error: 'Fichier invalide' }, { status: 400 });
  try {
    const buf = await sharp(file).rotate().resize({ width: 480, withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
    return new NextResponse(new Uint8Array(buf), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'Image illisible' }, { status: 404 });
  }
}
