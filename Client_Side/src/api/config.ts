export type ReactAppPublicEnvKey =
  | 'REACT_APP_REGION'
  | 'REACT_APP_API_URL'
  | 'REACT_APP_ENVIRONMENT'
  | 'REACT_APP_SHUFTIPRO_CLIENT_ID'
  | 'REACT_APP_SHUFTIPRO_SECRET_KEY'
  | 'REACT_APP_SHUFTIPRO_BASE_URL'
  | 'REACT_APP_SHUFTIPRO_CALLBACK_URL';

declare global {
  interface Window {
    __ENV__?: Partial<Record<ReactAppPublicEnvKey, string>>;
  }
}

const buildTime: Record<ReactAppPublicEnvKey, string> = {
  REACT_APP_REGION: process.env.REACT_APP_REGION || '',
  REACT_APP_API_URL: process.env.REACT_APP_API_URL || '',
  REACT_APP_ENVIRONMENT: process.env.REACT_APP_ENVIRONMENT || '',
  REACT_APP_SHUFTIPRO_CLIENT_ID: process.env.REACT_APP_SHUFTIPRO_CLIENT_ID || '',
  REACT_APP_SHUFTIPRO_SECRET_KEY: process.env.REACT_APP_SHUFTIPRO_SECRET_KEY || '',
  REACT_APP_SHUFTIPRO_BASE_URL: process.env.REACT_APP_SHUFTIPRO_BASE_URL || '',
  REACT_APP_SHUFTIPRO_CALLBACK_URL: process.env.REACT_APP_SHUFTIPRO_CALLBACK_URL || '',
};

export function getReactAppEnv(key: ReactAppPublicEnvKey, defaultValue = ''): string {
  if (typeof window !== 'undefined' && window.__ENV__) {
    const w = window.__ENV__[key];
    if (w !== undefined && w !== '') {
      return w;
    }
  }
  const b = buildTime[key];
  if (b !== undefined && b !== '') {
    return b;
  }
  return defaultValue;
}

export function getRegion(): string {
  return (getReactAppEnv('REACT_APP_REGION', 'sm') || 'sm').trim() || 'sm';
}

export const REGION = (process.env.REACT_APP_REGION ?? '').trim() || 'sm';

export const API_PREFIX = '/api/v1';

const REGION_BACKENDS: Record<string, string> = {
  local: 'http://localhost:5000',
  eu: 'https://be.riverprime.eu',
  mu: 'https://be.riverprime.mu',
  my: 'https://be.riverprime.my',
  sm: 'https://be.salamfx.com',
  svg: 'https://be.riverex.com',
};


export function getBackendUrlByRegion(region: string = getRegion()): string {
  const apiUrl = (getReactAppEnv('REACT_APP_API_URL') || '').trim();
  if (apiUrl) {
    return noTrailingSlash(apiUrl);
  }
  return noTrailingSlash(REGION_BACKENDS[region] ?? REGION_BACKENDS.sm);
}

export function getOriginHeaderForRegion(): string {
  const region = getReactAppEnv('REACT_APP_REGION', 'sm');
  return REGION_BACKENDS[region] || REGION_BACKENDS.sm;
}

function noTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function getDefaultBackendOriginSync(): string {
  return noTrailingSlash(getBackendUrlByRegion(getRegion()));
}

export function getFullUrl(apiPath: string, baseOverride?: string): string {
  const p = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const base = baseOverride !== undefined ? baseOverride.trim() : getDefaultBackendOriginSync();
  if (!base) {
    return p;
  }
  return `${noTrailingSlash(base)}${p}`;
}

// Public path fragments (no `client_token` required for portal `api.*` gate)
export const PUBLIC_ENDPOINTS: readonly string[] = [
  'auth/login',
  'auth/register',
  'settings/public',
  'register',
  'uploads/kyc-agreements/public',
  'uploads/kyc-agreement/',
  'company-info',
  'landing/',
  'health',
  'clients/portal/auth/login',
  'clients/portal/auth/forgot-password',
  'clients/portal/auth/reset-password',
  'register-corporate',
  'verification/',
  'kyc-agreements',
];
