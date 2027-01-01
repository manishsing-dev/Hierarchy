# Hierarchy — React + Vite migration, phase 2: isolated read-only access

A genuine React frontend foundation (not a WebView, iframe or a wrapper around legacy app.js). It is a separate client-only Vite build with a fictional read-only repository; the deployed GitHub Pages site still serves the proven legacy `../dist` implementation. Do not publish `web-react/dist` as the real family workspace until feature parity and live access validation are complete.

## Try locally

Node 24, from this directory:

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Pinned React 19.3.1, Vite 8.4.6 and plugin-react 6.4.0. Build output remains here, ignored by Git; existing Pages deploy stays unchanged. Preview stores only a visual theme preference locally, and uses exclusively fictional records. Default preview never initializes Supabase or reads private records. The optional isolated read-only QA build is described below. No family write or server key is supported. Optional profile fields are a discard-only mock and blood-group guide is educational, never a clinical match.

## Architecture

- `src/components/`: independent React cards, panels, ribbon layer, sidebar, canvas and 80% drawer. `ui/` provides reusable buttons, badges and panels.
- `src/hooks/`: theme, family navigation and viewport state. Primary canvas remains mounted while the drawer uses the same renderer with independent viewport state.
- `src/domain/`: pure layout, family graph, color variants, connectors and educational red-cell type compatibility.
- `src/styles/`: reusable design tokens with light/dark/system choices, plus scope-specific layout/card styles.
- `src/services/`: fictional repository and opt-in read-only Supabase adapter. Verifies the user with getUser, checks existing workspace role, loads the exact hierarchy_snapshot RPC, and signs only referenced private member portraits.
- `tests/`: module-size gate (300 lines), legacy layout/graph parity, 64-group-pair educational compatibility, read repository authorization/cancellation and built React UI smoke tests.

See [FEATURE_PARITY.md](FEATURE_PARITY.md) and [PROFILE-DATA-DESIGN.md](PROFILE-DATA-DESIGN.md). The migration is incremental: don't remove, hide or claim production parity for an existing capability until its replacement has been tested.

## Isolated read-only QA (not deployed)

Only for a disposable test project with the existing Hierarchy migrations and an explicitly authorized fictional test account. Copy `.env.example` to `.env.local` and supply an HTTPS origin and a publishable browser key; never use a secret or service-role key, or commit an environment file. Keep the default fictional mode for public previews. QA uses in-memory sessions (no persisted auth), local-only sign-out, no URL session detection, and a separately lazy-loaded provider bundle. A successful sign-in does not grant family access: both the server-verified user and existing owner/contributor membership must be accepted. Snapshot errors and auth transitions clear the private view; cancellation prevents old responses from repopulating it. Portrait failure shows initials, not a public object URL.

This is an adapter tested against fictional mocked responses and the existing checked-in schema, not a completed real-provider acceptance test. Signed images, actual network/auth flows, invite/recovery, realtime, mutations, settings/home persistence and admin parity remain gates. Do not configure or publish against the live family without the owner's specific approval. No existing database schema, policy, account or live site is modified by this phase.
