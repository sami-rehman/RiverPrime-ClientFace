import { useState, useEffect, useCallback } from 'react';
import { api, endpoints, API_PREFIX } from '../api';

function pickPhotoUrl(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const o = data as Record<string, unknown>;
  if (o.success === false) return null;
  const u = o.url;
  if (typeof u === 'string' && u.trim()) return u.trim();
  const nested = o.data;
  if (nested && typeof nested === 'object') {
    const inner = (nested as Record<string, unknown>).url;
    if (typeof inner === 'string' && inner.trim()) return inner.trim();
  }
  return null;
}

/** `/uploads/...` from API → absolute URL on the backend origin (SPA-safe). */
function toPhotoSrc(relativeOrAbsolute: string | null): string | null {
  if (!relativeOrAbsolute?.trim()) return null;
  const t = relativeOrAbsolute.trim();
  if (/^https?:\/\//i.test(t)) return t;
  return `${API_PREFIX}${t.startsWith('/') ? t : `/${t}`}`;
}

type Listener = (url: string | null) => void;
const listeners = new Set<Listener>();

function emitPortalProfilePhoto(url: string | null) {
  listeners.forEach((l) => l(url));
}

function subscribePortalProfilePhoto(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const ALLOWED_EXT = /\.(jpe?g|png|gif|webp)$/i;
const MAX_BYTES = 5 * 1024 * 1024;

function isAllowedImageType(file: File): boolean {
  const mime = file.type?.toLowerCase() || '';
  if (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mime)) return true;
  return ALLOWED_EXT.test(file.name);
}

const photoEndpoint = () => endpoints.portal.profilePhoto();

let cachedPhotoSrc: string | null = null;
let metadataInflight: Promise<string | null> | null = null;

async function loadPhotoSrcShared(): Promise<string | null> {
  if (metadataInflight) return metadataInflight;
  const run = (async () => {
    try {
      const data = await api.get(photoEndpoint());
      const src = toPhotoSrc(pickPhotoUrl(data));
      cachedPhotoSrc = src;
      return src;
    } catch {
      cachedPhotoSrc = null;
      return null;
    } finally {
      metadataInflight = null;
    }
  })();
  metadataInflight = run;
  return run;
}

export type UploadPortalPhotoResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

export function usePortalProfilePhoto() {
  const [photoUrl, setPhotoUrl] = useState<string | null>(cachedPhotoSrc);
  const [photoLoading, setPhotoLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const refreshPhoto = useCallback(async () => {
    try {
      const u = await loadPhotoSrcShared();
      setPhotoUrl(u);
      return u;
    } catch {
      setPhotoUrl(null);
      return null;
    } finally {
      setPhotoLoading(false);
    }
  }, []);

  useEffect(() => {
    setPhotoLoading(true);
    void refreshPhoto();
    const unsub = subscribePortalProfilePhoto((url) => {
      setPhotoUrl(url);
      setPhotoLoading(false);
    });
    return unsub;
  }, [refreshPhoto]);

  const uploadPhoto = useCallback(async (file: File): Promise<UploadPortalPhotoResult> => {
    if (file.size > MAX_BYTES) return { ok: false, error: 'Maximum file size is 5MB.' };
    if (!isAllowedImageType(file)) return { ok: false, error: 'Use JPG, PNG, GIF, or WebP.' };
    const formData = new FormData();
    formData.append('photo', file);
    setUploading(true);
    try {
      const data = await api.upload(photoEndpoint(), formData);
      let src = toPhotoSrc(pickPhotoUrl(data));
      if (!src) {
        cachedPhotoSrc = null;
        metadataInflight = null;
        src = await loadPhotoSrcShared();
      } else {
        cachedPhotoSrc = src;
      }
      if (!src) return { ok: false, error: 'Upload succeeded but no image URL was returned.' };
      setPhotoUrl(src);
      emitPortalProfilePhoto(src);
      return { ok: true, url: src };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Upload failed.';
      return { ok: false, error: msg };
    } finally {
      setUploading(false);
    }
  }, []);

  return { photoUrl, photoLoading, uploading, refreshPhoto, uploadPhoto };
}
