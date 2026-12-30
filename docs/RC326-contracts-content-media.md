# RC3.26 — contracts, bilingual content and media (staging)
- Contract record editor: party, number, start/end, integer amount and currency, terms, optional HTTPS document link; obligation title/owner/due/status, action history and revision lock.
- Content record editor: Persian and English title/body, type, related media, preview; existing draft/published/withdrawn workflow is isolated to staging. Plain text is escaped; no arbitrary HTML execution.
- Media library: actual authenticated bounded PNG/JPEG/WebP uploads, HTTPS links for larger files, title and bilingual alt editing, archive/restore; no external fetch or paid object storage. Global cap 100 assets, 256 KiB per image. Archived assets remain available to existing published content. No deletion of linked media.
- Test data only; no contract signature, live public website publication, payment/ledger, or large-video hosting. No production Worker, DB or new paid service.
- Migration creates only staging_record_details and staging_media_assets and an index. Existing rows remain unchanged. Obtain D1 Time Travel bookmark before migration.
