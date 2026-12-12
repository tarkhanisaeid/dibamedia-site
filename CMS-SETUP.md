# Diba Media CMS — independent admin

No external identity provider, payment card, or additional paid service is required.
The first release supports a single administrator using a dedicated high-entropy
access key. The existing D1 content, revisions, audit and media tables remain intact.

## Configure the admin

Set a Worker secret named `CMS_ADMIN_KEY` using a cryptographically generated
32-byte random value encoded as 64 lowercase hexadecimal characters.
Do not put it in Git, a URL, logs, a plain environment variable, or a public file.
Use the Cloudflare Worker secret setting (not account-level Secrets Store).
Keep the key in a password manager and never reuse another service's password.

Navigate to `/admin` over HTTPS, paste the key, and sign in. The session cookie
is signed, host-bound, Secure, HttpOnly, SameSite=Strict, and expires after two
hours. All mutations require a matching Origin and session-specific CSRF token.
Logout clears the local cookie. Rotating the Worker secret invalidates all
existing sessions, including any copied session cookie. If a device or key is
lost, rotate the secret and sign in again. There is no self-service password
reset, team account management, or server-side per-session revocation in this
single-admin release.

## Content workflow

- `/admin/content?lang=fa` and `?lang=en`: edit the selected language.
- Save the form as a draft, then publish the saved draft separately.
- Empty fields use the original static site copy.
- History: `/admin/history?lang=fa&section=hero`. Restore creates a new draft;
  the current public version stays unchanged until explicitly published.
- Each mutation uses a revision check and an atomic D1 batch with an audit entry.
- The existing first-release schema needs no migration.
- No database changes or public deployment should be performed for test data.

## Tests and deployment

Run `node --test tests/*.test.mjs` with Node 24+. Includes an in-memory SQLite
adapter and HTTP-level login, session, CSRF, save, publish, restore, and logout
tests. Test the version preview before changing production traffic.
The homepage and admin routes use selective worker-first routing. Static media
and styles remain asset-first. Dynamic requests count against the existing Worker
allowance. No paid services are to be enabled.

## Production release

Production URL: https://dibamedia-site.tarkhani-saeid.workers.dev/admin
Version previews are disabled after release to prevent old versions from accepting
an obsolete access key against the production database. Use an isolated test
database and distinct access key for a future temporary preview; disable it again
after testing. Keep the production secret in Cloudflare, not in version control.
