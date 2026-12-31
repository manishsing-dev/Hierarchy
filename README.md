# Hierarchy

A private, single-owner hierarchy tree built with HTML, CSS, vanilla JavaScript, and **Supabase** (Postgres, Private Storage, Auth, and Realtime). Starts completely empty with **zero dummy data** for real records only.

## How access & approvals work

- **Single Owner (`msms5476m@gmail.com`):** Full control over live tree data, direct uploads, and the **Admin & Approvals** dashboard. Auto-assigned `owner` on first confirmed sign-in/signup via `private.bootstrap_owner()`.
- **Shareable Invite Links (`?invite=<token>`):** Generated inside **Admin → Share Links** (stored strictly as SHA-256 hashes in `public.invite_links`, with optional max uses, expiry, pause, and revoke). Anyone signing up through a valid link joins as a **`contributor`**.
- **Access Requests (no invite link):** Signed-in users without an invite link wait on a private lock screen and can send an access request, which the owner approves/declines inside **Admin → People & Access**.
- **Approval Queue (`public.change_requests`):** Contributors can view the approved tree and submit **new person**, **connection**, **edit**, or **removal** requests (with optional photos held in a quarantined `requests/<user_id>/` prefix in private Storage). **Nothing touches the live tree until the owner clicks Approve.**
- **Private Storage (`portraits` bucket, `public = false`):** `700 KB` max, PNG/JPEG/WebP/GIF only, delivered strictly via 1-hour **signed URLs**.
- **Zero anonymous access:** `anon` has no privileges on any table, RPC, Realtime stream, or Storage object.

## UI & navigation

- **Full-canvas tree:** left sidebar removed for maximum breathing room.
- **Photo-first expandable cards:** white-framed rounded squircle cards (~85–90% portrait image, ~10–15% name and birth year overlay) that smoothly expand downward on click to show role, full dates, location, bio snippet, and a `View full profile ↗` button.
- **On-demand person details:** hidden until a person is clicked — slides in as a **right-side drawer** on desktop (`×`, `Escape`, or empty-canvas click closes it), and opens as a **bottom-sheet modal** on mobile.
- **Admin / Requests tab:** shows live pending counts via Supabase Realtime.

## Project structure

- `dist/index.html` — app shell, private auth gate, full-canvas tree, Admin tab, bottom-sheet modal
- `dist/style.css` — responsive full-canvas layout, slide-over drawer, mobile bottom sheet, Admin/Invite UI, dark/light themes
- `dist/supabase-config.js` — public Supabase URL & publishable key (RLS-protected)
- `dist/supabase-sync.js` — `HierarchyCloud` private Auth, hashed invite links, approval queue, signed Storage URLs, Realtime
- `dist/journey.js` — connection pathfinding, kinship labels, animated camera trace, speed controls
- `dist/app.js` — graph rendering, drawer/bottom-sheet interactions, contributor request flow, Admin dashboard
- `supabase/migrations/20261231000001_hierarchy_private_schema.sql` — complete private single-owner schema, RLS, invite RPC, Storage policies, Realtime
- `.github/workflows/pages.yml` — automatic GitHub Pages deployment from `dist/`


## Hierarchy consistency hotfix

- A connected family starts at Gen 1 (the oldest connected generation). Each parent is exactly one level above their child, and partners share a level. Adding an ancestor adjusts the relevant branch automatically. Unconnected profiles may retain a manually selected generation.
- Member creation, profile edits, existing-member connections, deletion, and confirmed backup restore use owner-only transactional RPCs. Invalid or contradictory connections leave the prior tree intact.
- One database snapshot now returns approved members, relationships, and workspace settings. Successful mutations return the updated snapshot directly instead of separate write/read requests; private portrait signing remains a separate authorized storage operation.
- The second migration also removes unnecessary authenticated table privileges, including TRUNCATE, which is not constrained by RLS. It does not modify photos, invite links or user access.
- Deployment order: run the reviewed migration on the exact Hierarchy project before publishing the cache-versioned frontend. No third-party access changes. Local DB regression: install pinned `@electric-sql/pglite@0.6.4` in an isolated test environment and run `node tests/hierarchy-db-smoke.mjs` (or supply `PGLITE_MODULE` with its module path). Uses only synthetic data with auth/storage stubs; actual production permissions and user flows must be checked separately.
