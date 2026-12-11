import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import sharp from 'sharp';
import {
  INBOX_PREFIX,
  inboxFile,
  isDev,
  listInbox,
  publicVehicleFile,
} from '@/lib/admin-photos';

// Outil local de gestion des photos : réécrit les fichiers JSON du dépôt
// et les images de public/images/vehicles/.
// Désactivé en production (le site publié ne doit jamais modifier ses données).
export const dynamic = 'force-dynamic';

const DATA_DIR = path.join(process.cwd(), 'src', 'data');
const VEHICLES = path.join(DATA_DIR, 'vehicles.json');
const OVERRIDES = path.join(DATA_DIR, 'vehicle-overrides.json');
// Tous les fichiers de données qui peuvent référencer une image (pour ne jamais supprimer une photo encore utilisée).
const DATA_FILES = [VEHICLES, OVERRIDES, path.join(DATA_DIR, 'stockcoach-vehicles.json'), path.join(DATA_DIR, 'auctions.json')];

// Taille maximale des photos importées (plus grand côté, en pixels).
const MAX_SIZE = 1920;

type Vehicle = { id: string; make?: string; model?: string; images?: string[] };
type Overrides = Record<string, { variants: { id: string; model: string; images: string[] }[] }>;

const forbidden = () => NextResponse.json({ error: 'Disponible uniquement en développement' }, { status: 403 });
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function readJson<T>(file: string): Promise<{ data: T; trailingNewline: boolean }> {
  const text = await fs.readFile(file, 'utf8');
  return { data: JSON.parse(text) as T, trailingNewline: text.endsWith('\n') };
}

async function writeJson(file: string, data: unknown, trailingNewline: boolean) {
  await fs.writeFile(file, JSON.stringify(data, null, 2) + (trailingNewline ? '\n' : ''), 'utf8');
}

export async function GET() {
  if (!isDev()) return forbidden();
  const { data: vehicles } = await readJson<Vehicle[]>(VEHICLES);
  const { data: overrides } = await readJson<Overrides>(OVERRIDES);
  const list: { id: string; label: string; images: string[] }[] = [];
  for (const v of vehicles) {
    list.push({ id: v.id, label: `${v.make ?? ''} ${v.model ?? ''} (${v.id})`.trim(), images: v.images ?? [] });
    for (const variant of overrides[v.id]?.variants ?? []) {
      list.push({ id: variant.id, label: `${v.make ?? ''} ${variant.model} (${variant.id})`.trim(), images: variant.images });
    }
  }
  return NextResponse.json({ vehicles: list, inbox: await listInbox() });
}

/** Dossier où ranger les nouvelles photos : celui qui contient déjà le plus de photos du véhicule. */
function destinationDir(id: string, current: string[]): string {
  const counts = new Map<string, number>();
  for (const url of current) {
    if (!publicVehicleFile(url)) continue;
    const dir = path.posix.dirname(url);
    counts.set(dir, (counts.get(dir) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ?? `/images/vehicles/${id.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}`;
}

/** Prochain numéro libre dans le dossier (01.jpg, 02.jpg…). */
async function nextNumber(dirAbs: string, current: string[]): Promise<number> {
  const names = [...(await fs.readdir(dirAbs).catch(() => [] as string[])), ...current.map(u => path.posix.basename(u))];
  let max = 0;
  for (const n of names) {
    const m = /^(\d+)\.[a-z]+$/i.exec(n);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

export async function POST(req: Request) {
  if (!isDev()) return forbidden();
  const body = (await req.json()) as { id?: unknown; images?: unknown };
  const { id, images } = body;
  if (typeof id !== 'string' || !Array.isArray(images) || !images.every(i => typeof i === 'string')) {
    return fail('Requête invalide');
  }
  if (new Set(images).size !== images.length) return fail('Une photo apparaît deux fois');

  // Retrouve le véhicule (fiche principale ou variante de couleur).
  const vehiclesFile = await readJson<Vehicle[]>(VEHICLES);
  const overridesFile = await readJson<Overrides>(OVERRIDES);
  const vehicle = vehiclesFile.data.find(v => v.id === id);
  const variant = vehicle
    ? undefined
    : Object.values(overridesFile.data).flatMap(e => e.variants ?? []).find(v => v.id === id);
  if (!vehicle && !variant) return fail('Véhicule introuvable', 404);
  const current = (vehicle ? vehicle.images : variant!.images) ?? [];

  // Les photos existantes doivent déjà appartenir au véhicule ; les nouvelles doivent venir de photos-a-traiter/.
  const imports: { index: number; source: string }[] = [];
  for (const [index, img] of images.entries()) {
    if (img.startsWith(INBOX_PREFIX)) {
      const source = inboxFile(img.slice(INBOX_PREFIX.length));
      if (!source) return fail(`Photo à importer invalide : ${img}`);
      if (!(await fs.stat(source).catch(() => null))?.isFile()) return fail(`Photo introuvable : ${img}`);
      imports.push({ index, source });
    } else if (!current.includes(img)) {
      return fail('Les photos ne correspondent pas', 409);
    }
  }
  const removed = current.filter(img => !images.includes(img));

  // Conversion des nouvelles photos en JPEG dans le dossier du véhicule.
  const final = [...images];
  const created: string[] = [];
  if (imports.length) {
    const dirUrl = destinationDir(id, current);
    const dirAbs = publicVehicleFile(dirUrl + '/x.jpg');
    if (!dirAbs) return fail('Dossier de destination invalide');
    const dir = path.dirname(dirAbs);
    await fs.mkdir(dir, { recursive: true });
    let n = await nextNumber(dir, current);
    try {
      for (const { index, source } of imports) {
        const name = `${String(n++).padStart(2, '0')}.jpg`;
        const target = path.join(dir, name);
        await sharp(source)
          .rotate()
          .resize({ width: MAX_SIZE, height: MAX_SIZE, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 85, mozjpeg: true })
          .toFile(target);
        created.push(target);
        final[index] = `${dirUrl}/${name}`;
      }
    } catch (e) {
      await Promise.all(created.map(f => fs.unlink(f).catch(() => {})));
      return fail(`Conversion impossible : ${(e as Error).message}`, 500);
    }
  }

  if (vehicle) {
    vehicle.images = final;
    await writeJson(VEHICLES, vehiclesFile.data, vehiclesFile.trailingNewline);
  } else {
    variant!.images = final;
    await writeJson(OVERRIDES, overridesFile.data, overridesFile.trailingNewline);
  }

  // Supprime du disque les photos retirées, sauf si un autre véhicule les utilise encore.
  const dataText = (await Promise.all(DATA_FILES.map(f => fs.readFile(f, 'utf8').catch(() => '')))).join('\n');
  const deleted: string[] = [];
  const kept: string[] = [];
  for (const url of removed) {
    const abs = publicVehicleFile(url);
    if (!abs || dataText.includes(JSON.stringify(url))) { kept.push(url); continue; }
    await fs.unlink(abs).then(() => deleted.push(url), () => kept.push(url));
  }

  return NextResponse.json({ ok: true, images: final, deleted, kept });
}
