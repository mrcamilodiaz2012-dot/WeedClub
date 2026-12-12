'use client';

import { googleMapsBrowserKey } from '@/lib/google-places';

type MapsWindow = Window & {
  google?: { maps?: { importLibrary?: (library: 'places') => Promise<unknown> } };
  weedClubGoogleMapsReady?: () => void;
};

let placesLibrary: Promise<unknown> | undefined;

export function loadGooglePlaces() {
  const mapsWindow = window as MapsWindow;
  if (!googleMapsBrowserKey) return Promise.reject(new Error('Google Maps no está configurado.'));

  if (!placesLibrary) {
    placesLibrary = new Promise<void>((resolve, reject) => {
      if (mapsWindow.google?.maps?.importLibrary) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      const url = new URL('https://maps.googleapis.com/maps/api/js');
      url.search = new URLSearchParams({
        key: googleMapsBrowserKey,
        loading: 'async',
        callback: 'weedClubGoogleMapsReady',
        v: 'weekly',
        language: 'es',
        region: 'ES',
      }).toString();

      const fail = () => {
        window.clearTimeout(timeout);
        delete mapsWindow.weedClubGoogleMapsReady;
        script.remove();
        reject(new Error('Google Maps no pudo cargarse.'));
      };
      const timeout = window.setTimeout(fail, 15000);
      mapsWindow.weedClubGoogleMapsReady = () => {
        window.clearTimeout(timeout);
        delete mapsWindow.weedClubGoogleMapsReady;
        resolve();
      };
      script.async = true;
      script.src = url.toString();
      script.onerror = fail;
      document.head.append(script);
    }).then(() => {
      const maps = mapsWindow.google?.maps;
      if (!maps?.importLibrary) throw new Error('Google Places no está disponible.');
      return maps.importLibrary('places');
    }).catch((error: unknown) => {
      placesLibrary = undefined;
      throw error;
    });
  }

  return placesLibrary;
}
