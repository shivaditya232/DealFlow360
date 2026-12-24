// Unified Axios client: delegates directly to src/lib/api.js so every service
// (including auth.service.js) shares identical auth, offline, and 401 handling.
import api from '../lib/api';

export { api };
export default api;
