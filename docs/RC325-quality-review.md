# DibaMedia RC3.25 — pilot usability review (2026-12-30)

Scope: no production change; existing independent demo and staging only. Authentication delivery postponed by owner request.

| Area | Implemented in staging | Remaining before operational launch |
|---|---|---|
| Staff roles and accounts | Create, activate, disable, change role, reset password, sign-in | Self-service reset and notification channel |
| Work queue | Assign, start, submit, return, approve, reassignment, history | Search/pagination, due dates, notifications |
| Membership and contracts | Record creation, scope, state, title/description editing, revision log | Structured member profile; contract metadata, commitments and financial schedules |
| IP catalog and content | Create/edit, review/publish state, scoped history | Full bilingual content editor, upload/media library, live publishing pipeline |
| Finance | Scoped counts of existing test tables | Actual ledger, installment and receipt workflow, financial reports |
| Commercial CRM | Work items and sample opportunities in demo | Dedicated opportunity records, contacts, interactions, follow-up schedule |
| Public documents | Informational summaries, FA/EN | Legal approval and full public editions only where authorized |
| Project reporting | Owner journal with scoped non-confidential updates | Operational acceptance and backup rehearsal |

RC3.25 changes: each owned staging record has a detail/editor screen, optimistic revision and action history. Unauthorized or stale edits are denied. History records the action and revision, not full historical field snapshots. Demo financial role action now opens financial view. Automated CI includes public-demo tests.
