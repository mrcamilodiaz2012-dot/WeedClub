import { createClient } from '@supabase/supabase-js';
import { DEMO_CLUBS } from '@/lib/catalog';
import { LANZAROTE_CLUBS } from '@/lib/lanzarote-clubs';
import { googlePlaceUrl } from '@/lib/google-places';
import type { Club } from '@/types';

export const LOCAL_CLUBS: Club[] = [...LANZAROTE_CLUBS, ...DEMO_CLUBS];

type ClubRow = Club & {
  owner_id?: string | null;
  website?: string | null;
  directory_lat?: number | null;
  directory_lng?: number | null;
};

function fromDatabase(row: ClubRow): Club {
  const { owner_id, website, directory_lat, directory_lng, ...club } = row;
  const isUnclaimed = owner_id === null;

  return {
    ...club,
    lat: club.lat ?? directory_lat ?? null,
    lng: club.lng ?? directory_lng ?? null,
    website_url: club.website_url ?? website ?? null,
    subscription_tier: isUnclaimed ? 'unclaimed' : club.subscription_tier,
    verification_status: isUnclaimed ? 'unverified' : club.verification_status,
    media_status: isUnclaimed && !club.cover_image_url ? 'reference' : club.media_status,
  };
}

function mergeClubs(remoteClubs: Club[], limit: number, city?: string) {
  const seen = new Set<string>();
  const localSlugs = new Set(LOCAL_CLUBS.map((club) => club.slug));

  return [...remoteClubs.filter((club) => !localSlugs.has(club.slug)), ...LOCAL_CLUBS]
    .filter((club) => {
      if (city && club.city?.toLocaleLowerCase('es') !== city.toLocaleLowerCase('es')) return false;
      const keys = [club.id, club.slug].filter(Boolean);
      if (keys.some((key) => seen.has(key))) return false;
      keys.forEach((key) => seen.add(key));
      return true;
    })
    .slice(0, limit);
}

function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getActiveClubs(limit = 50, city?: string): Promise<Club[]> {
  try {
    const supabase = publicClient();
    if (!supabase) return mergeClubs([], limit, city);

    let query = supabase
      .from('clubs')
      .select('*')
      .eq('status', 'active');
    if (city) query = query.ilike('city', city);
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(limit)
      .abortSignal(AbortSignal.timeout(4_000));

    if (error || !data?.length) return mergeClubs([], limit, city);
    const remoteClubs = (data as ClubRow[]).map(fromDatabase);
    return mergeClubs(remoteClubs, limit, city);
  } catch {
    return mergeClubs([], limit, city);
  }
}

export async function getClubByIdentifier(identifier: string): Promise<Club | null> {
  const legacyAliases: Record<string, string> = {
    '1': 'green-leaf-club-1',
    '2': 'green-leaf-club-2',
    '3': 'canna-valencia',
    '4': 'costa-blanca-social',
    'green-leaf-1': 'green-leaf-club-1',
    'green-leaf-2': 'green-leaf-club-2',
  };
  const resolvedIdentifier = legacyAliases[identifier] ?? identifier;
  const localClub = LOCAL_CLUBS.find(
    (club) => club.slug === resolvedIdentifier || club.id === resolvedIdentifier,
  );
  if (localClub) return withGooglePlace(localClub, publicClient(), null);

  if (!/^[a-zA-Z0-9-]+$/.test(identifier)) return null;

  try {
    const supabase = publicClient();
    if (!supabase) return null;

    const bySlug = await supabase
      .from('clubs')
      .select('*')
      .eq('slug', identifier)
      .eq('status', 'active')
      .abortSignal(AbortSignal.timeout(4_000))
      .maybeSingle();

    if (bySlug.data) return withGooglePlace(fromDatabase(bySlug.data as ClubRow), supabase, bySlug.data.id);

    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(identifier)) {
      const byId = await supabase
        .from('clubs')
        .select('*')
        .eq('id', identifier)
        .eq('status', 'active')
        .abortSignal(AbortSignal.timeout(4_000))
        .maybeSingle();
      if (byId.data) return withGooglePlace(fromDatabase(byId.data as ClubRow), supabase, byId.data.id);
    }
  } catch {
    return null;
  }

  return null;
}

async function withGooglePlace(club: Club, supabase: ReturnType<typeof publicClient>, databaseId: string | null): Promise<Club> {
  if (!supabase || club.is_demo) return club;

  try {
    const query = supabase.from('club_google_places').select('place_id').eq('club_slug', club.slug);
    const { data } = await (databaseId ? query.eq('club_id', databaseId) : query.is('club_id', null))
      .abortSignal(AbortSignal.timeout(2500)).maybeSingle();
    if (!data?.place_id) return club;

    return {
      ...club,
      google_place_id: data.place_id,
      google_maps_url: googlePlaceUrl(data.place_id, `${club.name}, ${club.locality ?? club.city ?? 'España'}`),
    };
  } catch {
    return club;
  }
}
