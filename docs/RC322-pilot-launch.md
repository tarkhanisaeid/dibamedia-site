# DibaMedia RC3.22 — controlled launch

Scope: private pilot on the existing staging Worker and staging D1 database; no production deploy or migration; no paid resource.
 
- Obtain a D1 Time Travel bookmark before applying the staging-only migration.
- Owner claim: operator with Cloudflare account access generates 256-bit random token; configure STAFF_OWNER_CLAIM as a secret containing the SHA-256 digest and expiry (milliseconds, max 48 hours). Never commit the token or owner key.
- Owner visits /staff/manage/claim, enters the token once using a POST form; the database records its digest as consumed. The owner key appears once with a secure owner session. Store in a password manager. Do not put tokens in the URL.
- Owner can use /staff/manage/project to register reports, /staff/manage to provision staff using official account lifecycle, then /staff/login to use a dedicated staff account. Use synthetic staging identities only.
- On pilot, record nonconfidential decisions and sample work; do not load customer contact lists, sensitive financial records or private contracts. Production public website and legal drafts are not changed during this step.
- Before wider use: complete CRM, media handling, financial ledger and full access/backup rehearsal; review the legal status of published documents. Do not describe pilot financial figures as actual outcomes.
