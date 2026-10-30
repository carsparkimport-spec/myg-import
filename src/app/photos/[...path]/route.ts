// Relais des photos Stockcoach : le visiteur ne voit que /photos/..., jamais l'hebergeur d'origine.
const ORIGIN = 'https://carconnexapp.blob.core.windows.net/images/Production/vehicle';
const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const SAFE_SEGMENT = /^[A-Za-z0-9_-]+(\.(jpe?g|png|webp))?$/i;

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (path.length !== 2 || !path.every(s => SAFE_SEGMENT.test(s))) {
    return new Response('Not found', { status: 404 });
  }

  const res = await fetch(`${ORIGIN}/${path.join('/')}`, { cache: 'no-store' });
  if (!res.ok || !res.body) return new Response('Not found', { status: 404 });

  // Seuls ces en-tetes sont renvoyes : aucun en-tete de l'hebergeur d'origine ne fuit
  return new Response(res.body, {
    headers: {
      'Content-Type': TYPES[path[1].split('.').pop()!.toLowerCase()] ?? 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
