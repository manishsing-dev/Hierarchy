# Tiwari Family Tree

An interactive, responsive family-tree website built with HTML, CSS, vanilla JavaScript, and **Supabase** (Postgres, Storage, Auth, and Realtime). The textured color ribbons use Canvas 2D and continuously flowing gradients. Includes dark/light/system themes, automatic member colors, per-member color customization, mobile panning and pinch zoom, a circular member picker, search, animated path tracing with speed controls, editable family profiles, timeline, and gallery.

## Live URL

- **GitHub Pages:** https://manishsing-dev.github.io/tiwari-family-tree/

## Supabase backend

- **Database tables (`public` schema, RLS enabled):**
  - `family_members` — profiles, generation, `spouse_id`, `sort_order`, `connection_color`, `photo_url`, `photo_path`
  - `family_relationships` — parent-child edges with foreign key cascade
  - `tree_settings` — shared workspace settings
  - `family_editors` — email/password editor allowlist (`owner` / `editor`)
- **Storage bucket:** `portraits` (public URL reads for avatars, `700 KB` max, PNG/JPEG/WebP/GIF only, editor-only uploads/updates/deletes)
- **Realtime:** enabled on `family_members`, `family_relationships`, and `tree_settings`
- **Access model:** Public read-only viewing for anyone with the link. Editing, linking, deleting, and portrait uploads require signing in with an authorized editor account (`public.family_editors`). The confirmed owner email (`niteshtiwari198810@gmail.com`) is automatically granted `owner` access on first confirmed sign-in/signup.
- **Schema & seed files:** `supabase/migrations/20261231000001_initial_family_tree_schema.sql` and `supabase/seed.sql`

### Grant additional family editors

Have the family member create an account via **Sign in → Create account**, then run in Supabase SQL Editor:

```sql
insert into public.family_editors (user_id, email, role)
select id, email, 'editor'
from auth.users
where lower(email) = lower('relative@example.com');
```

## Run locally

```sh
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. No package installation or build step is required.

## Project structure

- `dist/index.html` — application markup
- `dist/style.css` — responsive design, themes, auth modal, and transitions
- `dist/supabase-config.js` — public Supabase URL and publishable key (RLS-protected)
- `dist/supabase-sync.js` — live Supabase Data, Auth, Storage, and Realtime client
- `dist/journey.js` — relationship pathfinding, kinship labels, animated camera trace, speed controls
- `dist/app.js` — family data, graph rendering, navigation, quick connect, and UI state
- `dist/assets/portraits.png` — legacy sprite fallback asset (live portraits are served from Supabase Storage)
- `supabase/migrations/` — Postgres schema, RLS policies, Storage policies, RPC, and Realtime setup
- `supabase/seed.sql` — seed rows for the 12 demo members and relationships
- `.github/workflows/pages.yml` — automatic GitHub Pages deployment from `dist/`
