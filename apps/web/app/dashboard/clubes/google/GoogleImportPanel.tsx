'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { GooglePlaceDetails } from '@/components/google-places/GooglePlaceDetails';
import { GooglePlaceSearch } from '@/components/google-places/GooglePlaceSearch';
import { googleMapsBrowserKey, googlePlaceUrl } from '@/lib/google-places';
import { publishGoogleDraft, saveGooglePlace, type ImportResult } from './actions';

export interface ClubOption {
  id: string;
  slug: string;
  name: string;
  status: string;
  locality: string | null;
  placeId: string | null;
}

const initialResult: ImportResult = { message: '', saved: false };
const input = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-emerald-700';
const button = 'rounded-xl bg-black px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';

function ResultMessage({ result }: { result: ImportResult }) {
  if (!result.message) return null;
  return <p role="status" className={`text-sm ${result.saved ? 'text-emerald-800' : 'text-red-700'}`}>{result.message}</p>;
}

function SaveSelection({ placeId, clubs, selectedTarget, onTargetChange }: {
  placeId: string;
  clubs: ClubOption[];
  selectedTarget: string;
  onTargetChange: (value: string) => void;
}) {
  const [result, action, pending] = useActionState(saveGooglePlace, initialResult);
  const linkedClub = clubs.find((club) => club.placeId === placeId);
  const replacingLink = Boolean(clubs.find((club) => club.slug === selectedTarget)?.placeId);
  if (linkedClub) return <p role="status" className="text-sm font-semibold text-emerald-800">Vinculado a {linkedClub.name}.</p>;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="placeId" value={placeId} />
      <label className="block space-y-1.5">
        <span className="text-sm font-semibold">Ficha en WeedClub</span>
        <select name="target" value={selectedTarget} onChange={(event) => onTargetChange(event.target.value)} className={input} required>
          <option value="">Selecciona una ficha</option>
          {clubs.map((club) => <option value={club.slug} key={club.slug}>{club.name}{club.locality ? ` · ${club.locality}` : ''}{club.placeId ? ' · Vinculada' : ''}</option>)}
          <option value="new">Crear un club nuevo</option>
        </select>
      </label>
      {selectedTarget === 'new' && <>
        <p className="text-sm text-gray-600">Añade los datos de tu directorio desde la web oficial o con la información que te dé el club.</p>
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Nombre</span><input name="name" className={input} maxLength={100} required /></label>
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Localidad</span><input name="locality" className={input} maxLength={100} placeholder="Por ejemplo, Costa Teguise" /></label>
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Dirección</span><input name="address" className={input} maxLength={200} /></label>
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Añadir coordenadas al mapa de WeedClub</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block space-y-1.5"><span className="text-sm">Latitud</span><input type="number" step="any" min="-90" max="90" name="latitude" className={input} /></label>
            <label className="block space-y-1.5"><span className="text-sm">Longitud</span><input type="number" step="any" min="-180" max="180" name="longitude" className={input} /></label>
          </div>
        </details>
      </>}
      <button className={button} disabled={pending || !selectedTarget}>
        {pending ? 'Guardando…' : selectedTarget === 'new' ? 'Guardar borrador' : replacingLink ? 'Cambiar vínculo' : 'Vincular ficha'}
      </button>
      <ResultMessage result={result} />
    </form>
  );
}

function PublishDraft({ club }: { club: ClubOption }) {
  const [result, action, pending] = useActionState(publishGoogleDraft, initialResult);

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="clubId" value={club.id} />
      <button className={button} disabled={pending}>{pending ? 'Publicando…' : 'Publicar ficha'}</button>
      <ResultMessage result={result} />
    </form>
  );
}

export function GoogleImportPanel({ clubs }: { clubs: ClubOption[] }) {
  const [search, setSearch] = useState({ query: '', number: 0 });
  const [queryInput, setQueryInput] = useState('Club social cannábico en Lanzarote');
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [target, setTarget] = useState('');

  function startSearch(query: string) {
    setPlaceId(null);
    setQueryInput(query);
    setSearch((previous) => ({ query, number: previous.number + 1 }));
  }

  return (
    <div className="space-y-8">
      {googleMapsBrowserKey ? (
        <section className="space-y-5 rounded-3xl border border-gray-100 bg-[#F5F5F7] p-5 md:p-6">
          <form onSubmit={(event) => {
            event.preventDefault();
            setTarget('');
            const query = String(new FormData(event.currentTarget).get('query') ?? '').trim();
            if (query) startSearch(query);
          }} className="space-y-2">
            <label htmlFor="google-club-query" className="text-sm font-semibold">Buscar en Google Maps</label>
            <div className="flex gap-2">
              <input id="google-club-query" name="query" className={input} maxLength={120} required value={queryInput} onChange={(event) => setQueryInput(event.target.value)} />
              <button className={button}>Buscar</button>
            </div>
          </form>
          {search.query && <GooglePlaceSearch key={search.number} query={search.query} onSelect={setPlaceId} />}
          {placeId && (
            <div className="space-y-5">
              <h2 className="text-lg font-bold">Revisar el local seleccionado</h2>
              <GooglePlaceDetails key={placeId} placeId={placeId} mapsUrl={googlePlaceUrl(placeId, search.query)} preview />
              <SaveSelection key={placeId} placeId={placeId} clubs={clubs} selectedTarget={target} onTargetChange={setTarget} />
            </div>
          )}
        </section>
      ) : <p className="rounded-2xl bg-gray-50 p-5 text-sm text-gray-700">Configura la clave de Google Maps para activar la búsqueda y la vista previa.</p>}

      <section className="space-y-3">
        <h2 className="text-xl font-display font-bold tracking-tight">Fichas de Lanzarote</h2>
        <ul className="divide-y divide-gray-100 rounded-3xl border border-gray-100 bg-white px-5">
          {clubs.map((club) => (
            <li key={club.slug} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <h3 className="font-semibold">{club.name}</h3>
                <p className="text-sm text-gray-600">{club.status === 'pending' ? 'Borrador' : club.status === 'suspended' ? 'Suspendida' : 'Publicada'} · {club.placeId ? 'Vinculada a Google' : 'Sin vincular'}</p>
              </div>
              {club.status === 'pending' && club.placeId && <PublishDraft club={club} />}
              {club.status === 'active' && club.placeId && <Link className="text-sm font-bold text-emerald-800" href={`/clubs/${club.slug}`}>Ver ficha</Link>}
              {googleMapsBrowserKey && !club.placeId && club.status !== 'suspended' && <button type="button" className="text-sm font-bold text-emerald-800" onClick={() => {
                setTarget(club.slug);
                startSearch(`${club.name} ${club.locality ?? 'Lanzarote'}`);
                document.getElementById('google-club-query')?.scrollIntoView({ block: 'center' });
              }}>Buscar coincidencia</button>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
