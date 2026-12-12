'use client';

import { useEffect, useRef, useState } from 'react';
import { isGooglePlaceId } from '@/lib/google-places';
import { loadGooglePlaces } from './load-places';

export function GooglePlaceSearch({ query, onSelect }: { query: string; onSelect: (placeId: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let active = true;
    let timeout: number | undefined;
    const finish = (result: typeof status) => {
      window.clearTimeout(timeout);
      if (active) setStatus(result);
    };

    void loadGooglePlaces().then(() => {
      if (!active) return;

      const widget = document.createElement('gmp-place-search') as HTMLElement & { places?: unknown[] };
      widget.setAttribute('orientation', 'vertical');
      widget.setAttribute('selectable', '');

      const template = document.createElement('template');
      template.slot = 'details-item';
      for (const field of ['name', 'address', 'media', 'rating']) {
        template.content.append(document.createElement(`gmp-place-${field}`));
      }

      const request = document.createElement('gmp-place-text-search-request');
      request.setAttribute('max-result-count', '15');
      request.setAttribute('location-restriction', '28.81,-13.93|29.28,-13.40');
      request.setAttribute('text-query', query);
      widget.append(template, request);

      widget.addEventListener('gmp-load', () => finish(widget.places?.length ? 'ready' : 'empty'));
      widget.addEventListener('gmp-error', () => finish('error'), { once: true });
      widget.addEventListener('gmp-select', (event) => {
        const { place } = event as Event & { place?: { id?: string } };
        if (isGooglePlaceId(place?.id)) onSelect(place.id);
      });
      timeout = window.setTimeout(() => finish('error'), 15000);
      container.append(widget);
    }).catch(() => finish('error'));

    return () => {
      active = false;
      window.clearTimeout(timeout);
      container.replaceChildren();
    };
  }, [query, onSelect]);

  return (
    <div aria-busy={status === 'loading'} className="space-y-2">
      <div ref={host} hidden={status !== 'ready'} />
      {status === 'loading' && <p className="text-sm text-gray-600" role="status">Buscando en Google Maps…</p>}
      {status === 'empty' && <p className="text-sm text-gray-600" role="status">No hay resultados. Prueba con el nombre del club o su localidad.</p>}
      {status === 'error' && <p className="text-sm text-gray-600" role="status">No se pudo completar la búsqueda. Comprueba la clave de Google Maps y vuelve a intentarlo.</p>}
    </div>
  );
}
