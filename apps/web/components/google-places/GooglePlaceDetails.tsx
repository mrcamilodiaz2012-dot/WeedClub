'use client';

import { useEffect, useRef, useState } from 'react';
import { loadGooglePlaces } from './load-places';

export function GooglePlaceDetails({ placeId, mapsUrl, preview = false }: {
  placeId: string;
  mapsUrl: string;
  preview?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let active = true;
    let timeout: number | undefined;

    void loadGooglePlaces().then(() => {
      if (!active) return;

      const widget = document.createElement('gmp-place-details');
      widget.className = 'weedclub-google-details';
      const request = document.createElement('gmp-place-details-place-request');
      request.setAttribute('place', placeId);
      widget.append(request);

      const media = document.createElement('gmp-place-media');
      media.setAttribute('lightbox-preferred', '');
      widget.append(media);

      if (preview) {
        for (const field of ['name', 'address', 'rating', 'opening-hours', 'phone-number', 'website']) {
          widget.append(document.createElement(`gmp-place-${field}`));
        }
      }

      const attribution = document.createElement('gmp-place-attribution');
      attribution.setAttribute('light-scheme-color', 'gray');
      widget.append(attribution);

      const finish = (result: 'ready' | 'error') => {
        window.clearTimeout(timeout);
        if (active) setStatus(result);
      };
      widget.addEventListener('gmp-load', () => finish('ready'), { once: true });
      widget.addEventListener('gmp-error', () => finish('error'), { once: true });
      timeout = window.setTimeout(() => finish('error'), 15000);
      container.append(widget);
    }).catch(() => {
      if (active) setStatus('error');
    });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      container.replaceChildren();
    };
  }, [placeId, preview]);

  return (
    <div className="space-y-3" aria-busy={status === 'loading'}>
      <div ref={host} hidden={status === 'error'} />
      {status === 'loading' && <p className="text-sm text-gray-500" role="status">Cargando contenido de Google Maps…</p>}
      {status === 'error' && <p className="text-sm text-gray-600" role="status">No se pudo cargar el contenido de Google Maps.</p>}
      <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline">
        Ver ficha en Google Maps
      </a>
    </div>
  );
}
