/** Build-time env vars from .env (inlined by webpack DefinePlugin) */
declare namespace NodeJS {
  interface ProcessEnv {
    readonly REACT_APP_REGION?: string;
    readonly REACT_APP_API_URL?: string;
    readonly REACT_APP_ENVIRONMENT?: string;
    readonly REACT_APP_SHUFTIPRO_CLIENT_ID?: string;
    readonly REACT_APP_SHUFTIPRO_SECRET_KEY?: string;
    readonly REACT_APP_SHUFTIPRO_BASE_URL?: string;
    readonly REACT_APP_SHUFTIPRO_CALLBACK_URL?: string;
  }
}
