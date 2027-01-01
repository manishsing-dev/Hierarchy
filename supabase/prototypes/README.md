# Isolated partnership v2 QA — not a production migration

This draft lives outside `supabase/migrations`. It deliberately refuses to run without an explicit **isolated fictional fixture** session flag. Never set that flag or execute the draft on the live family database.

Run locally using the pinned test dependencies:
```sh
npm ci --prefix tests
npm run test:partnership-v2 --prefix tests
```

The test constructs a brand new in-memory PGlite database and installs the three existing checked-in migrations before adding synthetic records. No Supabase project connection, credentials, real account or real family data required.

## Draft versioned contract

- `hierarchy_snapshot_v2()` returns the validated workspace member snapshot, explicit parent relationships, version 2 and all current/historical partnership episodes. The old single-spouse pointer is not returned as a v2 fact.
- `hierarchy_create_episode_v2` permits multiple active partners with distinct people, rejects duplicate active pair/self/missing endpoints, stores optional year/exact dates, and atomically normalizes current-episode generation constraints.
- `hierarchy_end_episode_v2` ends one exact active episode after checking expected revision, including bereavement or divorce. Other partnerships and parent edges remain.
- `hierarchy_create_child_v2` requires one recorded parent and an explicit other-parent decision (null means unknown), not a spouse guess. `hierarchy_set_child_parents_v2` checks exact previous parent set and only replaces that child's selected edges.
- Private episode and audit tables use RLS; authenticated workspace members can read episodes, only owner can read audit and call narrow validated write operations. Direct writes, nonmembers, contributor mutations and anonymous access fail. Public RPC wrappers use invoker and private definer functions check authenticated owner membership with fixed empty search path.
- Guarded backfill preserves reciprocal legacy current pairs and each former record's original ID/end date; refuses inconsistent pointers. No invented dates or silent inference from deceased flags.
- For the fixture **only**, legacy mutation RPCs/table writes and old snapshot RPC are revoked. A v1 client cannot safely represent/edit multiple episodes. A production transition cannot simply install this prototype: complete v2 clients and version-specific APIs for edit/delete/merge/restore, owner approval workflow, backup/recovery with portrait/event/history retention, migration dry-run with reviewed conflicts, real disposable Supabase integration and network/auth checks are still required. Preserve original records and rehearse rollback before cutover; never restore a single spouse pointer after v2 writes.

References: [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security), [database functions](https://supabase.com/docs/guides/database/functions). The existing workspace role predicates, not client claims, determine access. Prototype tested against PGlite; no real-provider certification.
