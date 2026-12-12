'use server';

import { revalidatePath } from 'next/cache';
import { CITIES } from '@/lib/catalog';
import { LOCAL_CLUBS } from '@/lib/clubs';
import { googleImportPath, isGooglePlaceId } from '@/lib/google-places';
import { getDirectoryAccess } from './access';

export interface ImportResult {
  message: string;
  saved: boolean;
}

const failure = (message: string): ImportResult => ({ message, saved: false });
const success = (message: string): ImportResult => ({ message, saved: true });

function refresh(slug: string, city?: string | null) {
  revalidatePath(googleImportPath);
  revalidatePath(`/clubs/${slug}`);
  if (!city) return;
  revalidatePath('/');
  revalidatePath('/clubs');
  revalidatePath('/buscar');
  revalidatePath('/mapa');
  const entry = CITIES.find((item) => item.name === city);
  if (entry) revalidatePath(`/ciudades/${entry.slug}`);
}

export async function saveGooglePlace(_: ImportResult, formData: FormData): Promise<ImportResult> {
  const { supabase, isAdmin } = await getDirectoryAccess();
  if (!isAdmin) return failure('Tu sesión no tiene acceso a la gestión del directorio.');

  const placeId = formData.get('placeId');
  if (!isGooglePlaceId(placeId)) return failure('Selecciona un resultado de Google Maps.');

  const target = formData.get('target');
  if (typeof target !== 'string' || !target) return failure('Selecciona la ficha que quieres vincular.');

  if (target === 'new') {
    const name = String(formData.get('name') ?? '').trim();
    const city = CITIES.find((entry) => entry.slug === 'lanzarote');
    const locality = String(formData.get('locality') ?? '').trim();
    const address = String(formData.get('address') ?? '').trim();
    const latitude = String(formData.get('latitude') ?? '').trim();
    const longitude = String(formData.get('longitude') ?? '').trim();
    const lat = latitude ? Number(latitude) : null;
    const lng = longitude ? Number(longitude) : null;
    if (!name || name.length > 100 || !city || locality.length > 100 || address.length > 200) {
      return failure('Indica el nombre y la zona del directorio.');
    }
    if ((lat === null) !== (lng === null) || (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) ||
        (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180))) {
      return failure('Introduce ambas coordenadas válidas o deja ambos campos vacíos.');
    }

    const nameSlug = name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!nameSlug) return failure('El nombre debe contener alguna letra o número.');

    const slug = nameSlug.endsWith(`-${city.slug}`) ? nameSlug : `${nameSlug}-${city.slug}`;
    const normalizedName = (value: string) => value.normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
    if (LOCAL_CLUBS.some((club) => club.slug === slug ||
      (club.city === city.name && normalizedName(club.name) === normalizedName(name)))) {
      return failure('Ya hay una ficha con ese nombre en la zona. Selecciónala para vincularla.');
    }

    const { error } = await supabase.rpc('create_google_club_draft', {
      p_slug: slug, p_name: name, p_city: city.name, p_province: city.province, p_place_id: placeId,
      p_locality: locality || null, p_address: address || null, p_lat: lat, p_lng: lng,
    });
    if (error?.code === '23505') return failure('Ese nombre o lugar de Google ya está vinculado a otra ficha.');
    if (error) return failure('No se pudo guardar el borrador. Comprueba la configuración de Supabase.');
    refresh(slug);
    return success('Borrador creado. Puedes publicarlo desde el listado de abajo.');
  }

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(target)) return failure('Selecciona una ficha válida.');
  const localClub = LOCAL_CLUBS.find((club) => club.slug === target && !club.is_demo);
  const { data: existing, error: existingError } = localClub ? { data: null, error: null }
    : await supabase.from('clubs').select('id').eq('slug', target).ilike('city', 'Lanzarote')
      .in('status', ['active', 'pending']).maybeSingle();
  if (existingError) return failure('No se pudo consultar la ficha seleccionada.');
  if (!localClub && !existing) return failure('No encontramos la ficha seleccionada.');

  const { error } = await supabase.from('club_google_places').upsert({
    club_slug: target, club_id: existing?.id ?? null, place_id: placeId,
  }, { onConflict: 'club_slug' });
  if (error?.code === '23505') return failure('Ese lugar de Google ya está vinculado a otra ficha de WeedClub.');
  if (error) return failure('No se pudo guardar el vínculo. Comprueba la configuración de Supabase.');
  refresh(target);
  return success('Ficha vinculada a Google Maps.');
}

export async function publishGoogleDraft(_: ImportResult, formData: FormData): Promise<ImportResult> {
  const { supabase, isAdmin } = await getDirectoryAccess();
  if (!isAdmin) return failure('Tu sesión no tiene acceso a la gestión del directorio.');

  const id = formData.get('clubId');
  if (typeof id !== 'string') return failure('No se encontró el borrador.');

  const { data: link, error: linkError } = await supabase.from('club_google_places')
    .select('club_slug').eq('club_id', id).maybeSingle();
  if (linkError || !link) return failure('No se encontró un borrador vinculado a Google.');

  const { data, error } = await supabase.from('clubs').update({ status: 'active' })
    .eq('id', id).eq('slug', link.club_slug).eq('status', 'pending').is('owner_id', null)
    .select('slug, city').maybeSingle();
  if (error || !data) return failure('No se pudo publicar el borrador o ya está publicado.');

  refresh(data.slug, data.city);
  return success('Ficha publicada en WeedClub.');
}
