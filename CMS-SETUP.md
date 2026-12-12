# CMS v0.2.1

Read-only dashboard at /admin. Before deploying, configure a Cloudflare Access application covering the admin routes on a supported hostname, with a restricted identity policy. Set ACCESS_ISSUER to the exact HTTPS team issuer (no trailing slash) and ACCESS_AUD to the application audience. Add approved lowercase email addresses to the existing editors table with the appropriate role. Do not commit credentials. Missing settings, invalid tokens and inactive users fail closed. No write endpoints exist yet.

Acceptance checks: public / and /en/ unchanged; anonymous /admin denied or redirected by Access; forged JWT denied; expired or wrong-audience JWT denied; inactive editor denied; authorized editor sees database counts; POST /admin denied; dashboard responses not cached. Test in an isolated preview before merging. Do not enable paid services without approval.
