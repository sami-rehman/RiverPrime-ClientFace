import {
  API_PREFIX,
  PUBLIC_ENDPOINTS,
  getFullUrl,
  getOriginHeaderForRegion,
  getBackendUrlByRegion,
  getRegion,
  getReactAppEnv,
} from './config';
import { endpoints } from './endpoints';
import { FORCE_PASSWORD_CHANGE_KEY } from '../common/constants';


export const config = {
  environment: getReactAppEnv('REACT_APP_ENVIRONMENT', 'development'),
};

const TOKEN_KEY = 'client_token';
const REFRESH_KEY = 'client_refresh_token';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

const getBackendUrlSync = (): string => getBackendUrlByRegion(getRegion());

export const getBaseUrl = async (): Promise<string> => {
  return getReactAppEnv('REACT_APP_API_URL') || getBackendUrlSync();
};

let isRefreshing = false;
let refreshPromise: Promise<string | null> | null = null;

async function setAuthToken(token: string, refreshToken?: string): Promise<void> {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(TOKEN_KEY, token);
    if (refreshToken) {
      localStorage.setItem(REFRESH_KEY, refreshToken);
      console.log('✅ Refresh token stored');
    }
  }
}

async function clearAuth(): Promise<void> {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem('client_data');
    localStorage.removeItem(FORCE_PASSWORD_CHANGE_KEY);
  }
  console.log('🔐 Authentication cleared');
}

async function performTokenRefresh(): Promise<string | null> {
  try {
    const refreshToken =
      typeof localStorage !== 'undefined' ? localStorage.getItem(REFRESH_KEY) : null;
    if (!refreshToken) {
      console.error('❌ No refresh token available');
      return null;
    }
    const baseUrl = await getBaseUrl();
    const endpoint = getFullUrl(endpoints.portal.auth.refresh(), baseUrl);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: getOriginHeaderForRegion(),
        Authorization: `Bearer ${refreshToken}`,
      },
      body: JSON.stringify({}),
    });
    if (!response.ok) {
      console.error('❌ Refresh request failed:', response.status);
      return null;
    }
    const data = await response.json();
    if (data?.success && data?.access_token) {
      await setAuthToken(data.access_token, data.refresh_token);
      return data.access_token as string;
    }
    return null;
  } catch (e: unknown) {
    console.error('❌ Token refresh failed:', e);
    return null;
  }
}

async function refreshAuthToken(): Promise<string | null> {
  if (isRefreshing && refreshPromise) {
    return refreshPromise;
  }
  isRefreshing = true;
  refreshPromise = performTokenRefresh();
  try {
    return await refreshPromise;
  } finally {
    isRefreshing = false;
    refreshPromise = null;
  }
}

export interface ApiRequestOptions extends RequestInit {
  skipGlobalLogoutOn401?: boolean;
  params?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
  /** Stripped before `fetch`; reserved for parity with shared request helpers. */
  raw?: boolean;
  /** Omit default `Content-Type: application/json` (e.g. GET binary profile photo). */
  skipDefaultJsonContentType?: boolean;
}

function isPublicPath(path: string): boolean {
  return PUBLIC_ENDPOINTS.some((pe) => path.includes(pe));
}

function appendParams(
  pathOrUrl: string,
  params?: ApiRequestOptions['params'],
): string {
  if (!params) {
    return pathOrUrl;
  }
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) {
      continue;
    }
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  if (!qs) {
    return pathOrUrl;
  }
  return pathOrUrl.includes('?') ? `${pathOrUrl}&${qs}` : `${pathOrUrl}?${qs}`;
}

function clearPortalSession(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem('client_data');
  localStorage.removeItem('account_manager');
  localStorage.removeItem(FORCE_PASSWORD_CHANGE_KEY);
}

async function buildFullUrl(url: string): Promise<string> {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  const baseUrl = await getBaseUrl();
  const rel = url;
  return `${baseUrl}${rel.startsWith('/') ? rel : `/${rel}`}`;
}


export async function apiFetch(url: string, options: ApiRequestOptions = {}): Promise<Response> {
  const { skipGlobalLogoutOn401, params, raw: _raw, skipDefaultJsonContentType, ...init } = options;
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;

  const headers: Record<string, string> = {
    ...(!skipDefaultJsonContentType && !(init.body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...((init.headers as Record<string, string>) || {}),
  };

  
  const isPublic = isPublicPath(url);

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else if (!isPublic) {
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    throw new Error('No authentication token');
  }

  let fullUrl = await buildFullUrl(url);
  fullUrl = appendParams(fullUrl, params);

  const doFetch = (): Promise<Response> =>
    fetch(fullUrl, {
      ...init,
      headers,
      credentials: 'include',
      mode: 'cors',
    });

  let response: Response;
  try {
    response = await doFetch();
  } catch (err) {
    throw err;
  }

  if (response.status === 401) {
    if (skipGlobalLogoutOn401) {
      return response;
    }

    // PUBLIC_ENDPOINTS: login/register/forgot-password etc. may return 401 for invalid
    // input — not session expiry. Never clear session or hard-redirect the SPA.
    if (isPublic) {
      return response;
    }

    if (!/^https?:\/\//i.test(url)) {
      try {
        const newToken = await refreshAuthToken();
        if (newToken) {
          headers['Authorization'] = `Bearer ${newToken}`;
          response = await doFetch();
          if (response.status !== 401) {
            return response;
          }
        }
      } catch {
        /* fall through to logout */
      }
    }

    clearPortalSession();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    return response;
  }

  return response;
}

async function parseJson<T = unknown>(resp: Response): Promise<T> {
  if (!resp.ok) {
    let message = `Request failed: ${resp.status} ${resp.statusText}`;
    try {
      const errData = (await resp.clone().json()) as { error?: string; message?: string };
      message = errData.error || errData.message || message;
    } catch {
      /* ignore */
    }
    const error: any = new Error(message);
    error.status = resp.status;
    error.response = resp;
    throw error;
  }
  const text = await resp.text();
  if (!text) {
    return undefined as unknown as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

export type ApiGetParams = Record<string, string | number | boolean | undefined | null>;

export const api = {
  setAuthToken,
  clearAuth,

  async get<T = any>(
    path: string,
    options: ApiRequestOptions = {},
    queryParams?: ApiGetParams,
  ): Promise<T> {
    const params = queryParams !== undefined ? queryParams : options.params;
    const resp = await apiFetch(path, { ...options, method: 'GET', params });
    return parseJson<T>(resp);
  },

  async post<T = any>(path: string, data?: any, options: ApiRequestOptions = {}): Promise<T> {
    const isForm = data instanceof FormData;
    const body = isForm ? (data as BodyInit) : data != null ? JSON.stringify(data) : undefined;
    const resp = await apiFetch(path, { ...options, method: 'POST', body });
    return parseJson<T>(resp);
  },

  async put<T = any>(path: string, data?: any, options: ApiRequestOptions = {}): Promise<T> {
    const isForm = data instanceof FormData;
    const body = isForm ? (data as BodyInit) : data != null ? JSON.stringify(data) : undefined;
    const resp = await apiFetch(path, { ...options, method: 'PUT', body });
    return parseJson<T>(resp);
  },

  async patch<T = any>(path: string, data?: any, options: ApiRequestOptions = {}): Promise<T> {
    const body = data != null ? JSON.stringify(data) : undefined;
    const resp = await apiFetch(path, { ...options, method: 'PATCH', body });
    return parseJson<T>(resp);
  },

  async del<T = any>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const resp = await apiFetch(path, { ...options, method: 'DELETE' });
    return parseJson<T>(resp);
  },

  async upload<T = any>(path: string, formData: FormData, options: ApiRequestOptions = {}): Promise<T> {
    const resp = await apiFetch(path, { ...options, method: 'POST', body: formData });
    return parseJson<T>(resp);
  },

  async download(path: string, options: ApiRequestOptions = {}): Promise<Blob> {
    const resp = await apiFetch(path, {
      ...options,
      method: 'GET',
      skipDefaultJsonContentType: true,
      headers: {
        Accept: '*/*',
        ...(options.headers as Record<string, string>),
      },
    });
    if (!resp.ok) {
      const e: Error & { status?: number } = new Error(`Download failed: ${resp.status}`);
      e.status = resp.status;
      throw e;
    }
    return resp.blob();
  },
};

export default api;
