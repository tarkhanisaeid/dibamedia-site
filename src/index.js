/**
 * Diba Media — static site worker.
 *
 * All traffic is served from the assets directory declared in
 * wrangler.jsonc. This entry point exists so the deployment does not
 * depend on the "assets-only worker" behaviour of a specific wrangler
 * version: the ASSETS binding is always available here.
 */
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
