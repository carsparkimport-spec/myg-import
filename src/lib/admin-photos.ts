import { promises as fs } from 'fs';
import path from 'path';

// Utilitaires de l'outil local /admin/photos (jamais utilisés en production).

export const ROOT = process.cwd();
export const INBOX_DIR = path.join(ROOT, 'photos-a-traiter');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const VEHICLE_IMAGES_DIR = path.join(PUBLIC_DIR, 'images', 'vehicles');

// Préfixe des photos à importer dans la liste envoyée par la page : "inbox:<dossier>/<fichier>"
export const INBOX_PREFIX = 'inbox:';

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|heic|heif|tiff?)$/i;

export const isDev = () => process.env.NODE_ENV !== 'production';

function isInside(parent: string, child: string) {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/** Chemin absolu d'une photo de photos-a-traiter, ou null si le chemin est invalide. */
export function inboxFile(relative: string): string | null {
  const abs = path.resolve(INBOX_DIR, relative);
  if (!isInside(INBOX_DIR, abs) || !IMAGE_EXT.test(abs)) return null;
  return abs;
}

/** Chemin absolu d'une image publique de véhicule ("/images/vehicles/..."), ou null. */
export function publicVehicleFile(url: string): string | null {
  if (!url.startsWith('/images/vehicles/')) return null;
  const abs = path.resolve(PUBLIC_DIR, '.' + decodeURI(url));
  return isInside(VEHICLE_IMAGES_DIR, abs) ? abs : null;
}

export type InboxFolder = { folder: string; files: string[] };

export async function listInbox(): Promise<InboxFolder[]> {
  const dirs = await fs.readdir(INBOX_DIR, { withFileTypes: true }).catch(() => []);
  const result: InboxFolder[] = [];
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const files = (await fs.readdir(path.join(INBOX_DIR, d.name)))
      .filter(f => IMAGE_EXT.test(f))
      .sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    if (files.length) result.push({ folder: d.name, files });
  }
  return result.sort((a, b) => a.folder.localeCompare(b.folder, 'fr'));
}
