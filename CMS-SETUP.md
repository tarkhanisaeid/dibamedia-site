# CMS development — setup and revision engine

Legacy configuration (superseded by planned independent login): read-only dashboard at /admin. For the old approach, configure a Cloudflare Access application covering the admin routes on a supported hostname, with a restricted identity policy. Set ACCESS_ISSUER to the exact HTTPS team issuer (no trailing slash) and ACCESS_AUD to the application audience. Add approved lowercase email addresses to the existing editors table with the appropriate role. Do not commit credentials. Missing settings, invalid tokens and inactive users fail closed. No write endpoints exist yet.

Acceptance checks: public / and /en/ unchanged; anonymous /admin denied or redirected by Access; forged JWT denied; expired or wrong-audience JWT denied; inactive editor denied; authorized editor sees database counts; POST /admin denied; dashboard responses not cached. Test in an isolated preview before merging. Do not enable paid services without approval.

## Content revision engine (development)

The existing D1 tables are sufficient; this change requires no database migration.
`saveDraft` creates a new draft revision; `publishContent` copies the validated
draft to public content for administrators only; `restoreRevision` creates a new
draft from a historical snapshot without changing public content. The content,
revision snapshot, and audit row are committed in one D1 batch, guarded by the
expected revision. A conflict returns `{saved:false}`. Revisions include a
baseline (first observed state) and all subsequent changes.

The authenticated history view is at
`/admin/history?lang=fa&section=hero` (or `en`); it is read-only. All mutation
functions are still internal. Do not expose write routes or merge to production
until independent login (without Zero Trust), CSRF protection, and end-to-end
acceptance tests are complete. The legacy Access setup above is not usable until
Access is enabled.

Run `node --test tests/*.test.mjs` on Node.js 24+ (Node SQLite required).
The automated lifecycle tests use an in-memory SQLite adapter for the existing
D1 schema. They validate SQL and transactional behavior locally, not a live
Cloudflare runtime or real identity provider.

The homepage and admin paths use selective `assets.run_worker_first` routing.
Static media and styles still use asset-first routing. Dynamic homepage requests
count against the existing Worker allowance; review quotas before deployment.
