import type { MunicipalityRef } from '@stromradar/shared';
import { useCallback, useState } from 'react';
import { api } from '../../services/api';

const MESSAGES: Record<number, string> = {
  1: 'Der Standortzugriff wurde nicht erlaubt. Gib stattdessen eine PLZ oder einen Ort ein.',
  2: 'Der Standort konnte nicht bestimmt werden. Gib stattdessen eine PLZ oder einen Ort ein.',
  3: 'Die Standortbestimmung hat zu lange gedauert. Versuche es nochmals.',
};

function currentPosition(): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve(coords), reject, {
      enableHighAccuracy: false,
      timeout: 10_000,
      maximumAge: 60_000,
    }),
  );
}

/** Browser position → municipality (GeoAdmin identify via the server). The position is not stored. */
export function useMunicipalityAtPosition() {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(async (): Promise<MunicipalityRef | null> => {
    if (!('geolocation' in navigator)) {
      setError('Dein Browser kann den Standort nicht bestimmen.');
      return null;
    }
    setLocating(true);
    setError(null);
    try {
      const coords = await currentPosition();
      const { municipality } = await api.reverse(coords.latitude, coords.longitude);
      if (!municipality) setError('Dein Standort liegt nicht in einer Schweizer Gemeinde.');
      return municipality;
    } catch (failure) {
      const code = (failure as GeolocationPositionError).code;
      setError(
        typeof code === 'number'
          ? (MESSAGES[code] ?? 'Der Standort konnte nicht bestimmt werden.')
          : 'Die Gemeinde zu deinem Standort konnte nicht ermittelt werden. Versuche es mit der PLZ.',
      );
      return null;
    } finally {
      setLocating(false);
    }
  }, []);

  return { locate, locating, error };
}
