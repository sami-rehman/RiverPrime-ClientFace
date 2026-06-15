export {
  api,
//   getBaseUrl,
//   config,
} from './requestMethods';
// export type {
//   ApiRequestOptions,
//   ApiGetParams,
// //   ApiResponse,
// } from './requestMethods';
export { ENDPOINTS, ep, endpoints } from './endpoints';
export type { Endpoints } from './endpoints';
export {
  API_PREFIX,
//   REGION,
  PUBLIC_ENDPOINTS,
  getFullUrl,
} from './config';

import { api } from './requestMethods';
export default api;
