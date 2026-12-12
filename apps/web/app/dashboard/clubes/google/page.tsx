import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { googleImportPath } from '@/lib/google-places';
import { LANZAROTE_CLUBS } from '@/lib/lanzarote-clubs';
import { getDirectoryAccess } from './access';
import { GoogleImportPanel, type ClubOption } from './GoogleImportPanel';

export const metadata: Metadata = {
  title: 'Vincular clubes con Google Maps | WeedClub',
  robots: { index: false, follow: false },
};

export default async function GoogleClubImportPage() {
  const { supabase, user, isAdmin } = await getDirectoryAccess();
  if (!user) redirect(`/login?next=${encodeURIComponent(googleImportPath)}`);
  if (!isAdmin) notFound();

  const [rows, links] = await Promise.all([
    supabase.from('clubs').select('id, slug, name, status, locality').ilike('city', 'Lanzarote').order('name'),
    supabase.from('club_google_places').select('club_slug, place_id'),
  ]);
  const placeIds = new Map(links.data?.map((link) => [link.club_slug, link.place_id]));
  const clubs = new Map<string, ClubOption>();
  for (const club of LANZAROTE_CLUBS) {
    clubs.set(club.slug, { ...club, locality: club.locality ?? null, placeId: placeIds.get(club.slug) ?? null });
  }
  for (const club of rows.data ?? []) {
    if (!clubs.has(club.slug)) clubs.set(club.slug, { ...club, placeId: placeIds.get(club.slug) ?? null });
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl bg-white px-5 pb-28 pt-10 md:px-8">
      <h1 className="text-3xl font-display font-black tracking-tight">Clubes de Lanzarote</h1>
      <p className="mb-7 mt-2 text-sm text-gray-600">Busca el local en Google Maps y vincúlalo con una ficha de WeedClub.</p>
      {rows.error || links.error
        ? <p role="alert" className="rounded-2xl bg-gray-50 p-5 text-sm text-gray-700">No se pudo cargar el directorio. Comprueba la migración de Google Places en Supabase y vuelve a intentarlo.</p>
        : <GoogleImportPanel clubs={[...clubs.values()].sort((first, second) => first.name.localeCompare(second.name, 'es'))} />}
    </main>
  );
}
