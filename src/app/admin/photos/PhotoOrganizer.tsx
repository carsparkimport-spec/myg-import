'use client';

import { useEffect, useMemo, useState } from 'react';

type Entry = { id: string; label: string; images: string[] };
type InboxFolder = { folder: string; files: string[] };

// Les photos venant de photos-a-traiter/ sont notées "inbox:<dossier>/<fichier>" jusqu'à l'enregistrement.
const INBOX_PREFIX = 'inbox:';
const isNew = (img: string) => img.startsWith(INBOX_PREFIX);
const inboxKey = (folder: string, file: string) => `${INBOX_PREFIX}${folder}/${file}`;
const preview = (img: string) =>
  isNew(img) ? `/api/admin/photos/source?f=${encodeURIComponent(img.slice(INBOX_PREFIX.length))}` : img;

export default function PhotoOrganizer() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [inbox, setInbox] = useState<InboxFolder[]>([]);
  const [inboxFolder, setInboxFolder] = useState('');
  const [currentId, setCurrentId] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/photos')
      .then(r => r.json())
      .then(({ vehicles, inbox }: { vehicles: Entry[]; inbox: InboxFolder[] }) => {
        setEntries(vehicles);
        setInbox(inbox);
        if (inbox[0]) setInboxFolder(inbox[0].folder);
        const golf = vehicles.find(e => e.id.includes('golf')) ?? vehicles[0];
        if (golf) { setCurrentId(golf.id); setImages(golf.images); }
      })
      .catch(() => setStatus('Impossible de charger les véhicules'));
  }, []);

  const saved = useMemo(() => entries.find(e => e.id === currentId)?.images ?? [], [entries, currentId]);
  const dirty = images.join('\n') !== saved.join('\n');
  const removedCount = saved.filter(img => !images.includes(img)).length;
  const addedCount = images.filter(isNew).length;
  const folderFiles = inbox.find(f => f.folder === inboxFolder)?.files ?? [];

  function choose(id: string) {
    if (dirty && !confirm('Des modifications ne sont pas enregistrées. Changer de véhicule quand même ?')) return;
    setCurrentId(id);
    setImages(entries.find(e => e.id === id)?.images ?? []);
    setSelected(null);
    setStatus('');
  }

  function swap(a: number, b: number) {
    if (a === b) return;
    setImages(prev => {
      const next = [...prev];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  }

  function move(from: number, to: number) {
    if (from === to) return;
    setImages(prev => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  function remove(i: number) {
    setImages(prev => prev.filter((_, j) => j !== i));
    setSelected(null);
  }

  function toggleInbox(key: string) {
    setImages(prev => (prev.includes(key) ? prev.filter(img => img !== key) : [...prev, key]));
    setSelected(null);
  }

  function addWholeFolder() {
    setImages(prev => [...prev, ...folderFiles.map(f => inboxKey(inboxFolder, f)).filter(k => !prev.includes(k))]);
    setSelected(null);
  }

  function clickPhoto(i: number) {
    if (selected === null) return setSelected(i);
    swap(selected, i);
    setSelected(null);
  }

  async function save() {
    if (removedCount && !confirm(
      `${removedCount} photo(s) seront retirées de ce véhicule et supprimées du disque ` +
      `(sauf si un autre véhicule les utilise). Continuer ?`,
    )) return;
    setSaving(true);
    setStatus(addedCount ? `Import de ${addedCount} photo(s)…` : 'Enregistrement…');
    try {
      const res = await fetch('/api/admin/photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentId, images }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setStatus(`Erreur : ${data.error ?? res.status}`);
      const final: string[] = data.images;
      setImages(final);
      setEntries(prev => prev.map(e => (e.id === currentId ? { ...e, images: final } : e)));
      const parts = ['Enregistré ✓'];
      if (addedCount) parts.push(`${addedCount} ajoutée(s)`);
      if (data.deleted?.length) parts.push(`${data.deleted.length} supprimée(s) du disque`);
      if (data.kept?.length) parts.push(`${data.kept.length} retirée(s) mais conservée(s) car utilisée(s) ailleurs`);
      setStatus(`${parts.join(' — ')}. Rechargez la fiche du véhicule pour voir le résultat.`);
    } catch {
      setStatus('Erreur réseau');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold mb-2">Photos des véhicules</h1>
      <p className="text-sm text-gray-600 mb-6">
        Cliquez sur une photo puis sur une autre pour les <strong>interchanger</strong>, ou faites glisser une photo
        pour la <strong>déplacer</strong>. Le bouton ✕ <strong>retire</strong> une photo. Ajoutez des photos depuis
        le dossier <code>photos-a-traiter/</code> en bas de page. La photo n°1 est celle affichée en couverture.
        Rien n&apos;est modifié tant que vous n&apos;avez pas cliqué sur <strong>Enregistrer</strong>.
      </p>

      <div className="sticky top-0 z-10 bg-white/95 py-3 flex flex-wrap items-center gap-3 mb-6">
        <select
          value={currentId}
          onChange={e => choose(e.target.value)}
          className="border rounded px-3 py-2 min-w-[320px]"
        >
          {entries.map(e => (
            <option key={e.id} value={e.id}>{e.label}</option>
          ))}
        </select>
        <button
          onClick={save}
          disabled={!dirty || saving}
          className="rounded bg-black text-white px-4 py-2 disabled:opacity-40"
        >
          Enregistrer
        </button>
        <button
          onClick={() => { setImages(saved); setSelected(null); setStatus(''); }}
          disabled={!dirty || saving}
          className="rounded border px-4 py-2 disabled:opacity-40"
        >
          Annuler
        </button>
        {dirty && (
          <span className="text-sm text-amber-700">
            {images.length} photo(s){addedCount ? ` · +${addedCount} à importer` : ''}
            {removedCount ? ` · −${removedCount} à supprimer` : ''}
          </span>
        )}
        {status && <span className="text-sm">{status}</span>}
      </div>

      {images.length === 0 && <p className="text-gray-500 mb-6">Aucune photo pour ce véhicule.</p>}

      <ol className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {images.map((src, i) => (
          <li
            key={src}
            draggable
            onDragStart={() => setDragFrom(i)}
            onDragOver={e => e.preventDefault()}
            onDrop={() => { if (dragFrom !== null) move(dragFrom, i); setDragFrom(null); setSelected(null); }}
            onDragEnd={() => setDragFrom(null)}
            onClick={() => clickPhoto(i)}
            className={`relative cursor-pointer rounded overflow-hidden border-4 select-none ${
              selected === i ? 'border-blue-500' : dragFrom === i ? 'border-gray-400 opacity-50' : isNew(src) ? 'border-green-500' : 'border-transparent'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview(src)} alt={`Photo ${i + 1}`} className="w-full aspect-[4/3] object-cover" draggable={false} />
            <span className="absolute top-1 left-1 rounded bg-black/70 text-white text-xs font-bold px-2 py-0.5">
              {i + 1}{isNew(src) && ' · nouvelle'}
            </span>
            <button
              aria-label="Retirer cette photo"
              title="Retirer cette photo"
              onClick={e => { e.stopPropagation(); remove(i); }}
              className="absolute top-1 right-1 rounded bg-red-600 text-white text-xs font-bold px-2 py-0.5 hover:bg-red-700"
            >✕</button>
            <div className="absolute bottom-1 right-1 flex gap-1">
              <button
                aria-label="Reculer"
                disabled={i === 0}
                onClick={e => { e.stopPropagation(); move(i, i - 1); }}
                className="rounded bg-white/90 px-2 text-sm disabled:opacity-30"
              >←</button>
              <button
                aria-label="Avancer"
                disabled={i === images.length - 1}
                onClick={e => { e.stopPropagation(); move(i, i + 1); }}
                className="rounded bg-white/90 px-2 text-sm disabled:opacity-30"
              >→</button>
            </div>
          </li>
        ))}
      </ol>

      <section className="mt-12 border-t pt-6">
        <h2 className="text-xl font-bold mb-2">Ajouter depuis photos-a-traiter/</h2>
        {inbox.length === 0 ? (
          <p className="text-sm text-gray-600">Le dossier <code>photos-a-traiter/</code> est vide ou absent.</p>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-4">
              Cliquez sur une photo pour l&apos;ajouter à la fin de la liste (ou la retirer si elle y est déjà).
              À l&apos;enregistrement, elle est convertie en JPEG (1920 px max) et rangée dans le dossier du véhicule.
              Le fichier d&apos;origine reste dans <code>photos-a-traiter/</code>.
            </p>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <select
                value={inboxFolder}
                onChange={e => setInboxFolder(e.target.value)}
                className="border rounded px-3 py-2 min-w-[240px]"
              >
                {inbox.map(f => (
                  <option key={f.folder} value={f.folder}>{f.folder} ({f.files.length})</option>
                ))}
              </select>
              <button onClick={addWholeFolder} className="rounded border px-4 py-2">
                Tout ajouter
              </button>
            </div>
            <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
              {folderFiles.map(file => {
                const key = inboxKey(inboxFolder, file);
                const added = images.includes(key);
                return (
                  <li key={key}>
                    <button
                      onClick={() => toggleInbox(key)}
                      title={file}
                      className={`relative block w-full rounded overflow-hidden border-4 ${added ? 'border-green-500' : 'border-transparent hover:border-gray-300'}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={preview(key)} alt={file} loading="lazy" className="w-full aspect-[4/3] object-cover" />
                      {added && (
                        <span className="absolute top-1 left-1 rounded bg-green-600 text-white text-xs font-bold px-2 py-0.5">
                          ✓ n°{images.indexOf(key) + 1}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
