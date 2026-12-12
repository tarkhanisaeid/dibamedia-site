import { admin } from './admin.js';
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/admin' || path.startsWith('/admin/')) return admin(request, env);
    return env.ASSETS.fetch(request);
  },
};
