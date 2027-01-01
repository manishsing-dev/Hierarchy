# Hierarchy — React + Vite migration, phase 1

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

Pinned React 19.3.1, Vite 8.4.6 and plugin-react 6.4.0. Build output remains here, ignored by Git; existing Pages deploy stays unchanged. Preview stores only a visual theme preference locally, and uses exclusively fictional records. No Supabase authentication, writes, private photos, sensitive personal records or service secrets. Optional profile fields are a discard-only mock and blood-group guide is educational, never a clinical match.

## Architecture

- `src/components/`: independent React cards, panels, ribbon layer, sidebar, canvas and 80% drawer. `ui/` provides reusable buttons, badges and panels.
- `src/hooks/`: theme, family navigation and viewport state. Primary canvas remains mounted while the drawer uses the same renderer with independent viewport state.
- `src/domain/`: pure layout, family graph, color variants, connectors and educational red-cell type compatibility.
- `src/styles/`: reusable design tokens with light/dark/system choices, plus scope-specific layout/card styles.
- `src/services/`: replaceable read-only fictional data repository. A future authorized Supabase adapter must preserve existing RPCs, RLS, auth and private portrait rules.
- `tests/`: module-size gate (300 lines), legacy layout/graph parity, 64-group-pair educational compatibility, and built React UI smoke tests.

See [FEATURE_PARITY.md](FEATURE_PARITY.md) and [PROFILE-DATA-DESIGN.md](PROFILE-DATA-DESIGN.md). The migration is incremental: don't remove, hide or claim production parity for an existing capability until its replacement has been tested.
