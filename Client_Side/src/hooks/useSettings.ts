import { useState, useEffect } from 'react';
import { api, endpoints } from '../api';
import { FALLBACK_SETTINGS } from '../common/constants';

let settingsCache: Record<string, any> | null = null;
let settingsError: string | null = null;
let inflight: Promise<void> | null = null;

async function loadSettingsIntoCache(): Promise<void> {
  try {
    let res: { success?: boolean; settings?: Record<string, any> };
    try {
      res = await api.get(endpoints.settings.public());
    } catch {
      res = await api.get(endpoints.settings.authenticated());
    }

    if (!res?.success) throw new Error('Failed to fetch settings');

    settingsCache = res.settings ?? { general: { ...FALLBACK_SETTINGS.general } };
    settingsError = null;
  } catch (e) {
    console.error('Error fetching settings:', e);
    settingsError = e instanceof Error ? e.message : 'Failed to fetch settings';
    settingsCache = { general: { ...FALLBACK_SETTINGS.general } };
  }
}

export const useSettings = () => {
  const [settings, setSettings] = useState<Record<string, any> | null>(settingsCache);
  const [loading, setLoading] = useState(settingsCache === null);
  const [error, setError] = useState<string | null>(settingsError);

  useEffect(() => {
    let mounted = true;

    if (settingsCache !== null) {
      setSettings(settingsCache);
      setError(settingsError);
      setLoading(false);
      return () => {
        mounted = false;
      };
    }

    if (!inflight) {
      inflight = loadSettingsIntoCache().finally(() => {
        inflight = null;
      });
    }

    void inflight.then(() => {
      if (!mounted) return;
      setSettings(settingsCache);
      setError(settingsError);
      setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, []);

  return { settings, loading, error, refetch: () => window.location.reload() };
};

export default useSettings;
