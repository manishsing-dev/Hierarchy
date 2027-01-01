# Hierarchy migration feature inventory

Baseline: published legacy 9749e08 (plus the separately requested doubled generation gap and card variants retained in the legacy source candidate). No production migration in phase 1. A successful build means only the listed React foundation works, not that all existing account and data features have been replaced.

| Area | Existing legacy | React phase 1 / acceptance remaining |
|---|---|---|
| App shell, light/dark/system | Present | React components and shared tokens; theme change smoke tested. Whole visual comparison in actual browser pending. |
| Member geometry and generation spacing | Bottom-up placement, 180×192 cards; requested row gap doubled | Exact synthetic box/size comparisons against updated legacy; 296 gap; no native geometry change. |
| Family graph, home and linked branches | Main suggestion, local saved home, all, parent/child portals, shared IDs | Pure graph port tested across every fictional root; main, back, all and branch projection tested. React home selection currently session-only; account-scoped home preference pending. |
| Drawer/full canvas/mobile | Existing right drawer, full canvas and mobile | Genuine independent React canvas, preserved primary mount, unique SVG IDs, mobile full navigation tested. Actual narrow/desktop browser and touch acceptance pending. |
| Cards, portraits and visual variants | Photo-first, private signed photos, colors, new male/female/neutral/memorial patterns | Reusable MemberCard and variants; fictional initials; no live media. Need signed URL handling, actual photo decode and matching card expansion. |
| Connectors & viewport | Matte animated canvas ribbons, pan/pinch/zoom/fit/trace | Pure edge geometry, static SVG ribbons and viewport controls. Animation texture, culling, inertia, real touch/drag and relationship trace parity pending. |
| Member search, list, relationships, timeline and gallery | Existing global views and filters | Family sidebar search and read-only profiles; full global pages and filters pending. |
| Right-click, edit, delete, add, photo uploads | Existing role-checked modal/confirmation workflows | Read-only foundation; do not add fake controls that imply writes. Port exact workflows, validation, duplicate checks and photo optimizer before migration. |
| Auth, signup, recovery, invite, sessions and realtime | Existing authorized Supabase client | No live access in React yet. Adapter with exact RPCs, auth URL handling, role/RLS and realtime contract needs tests. |
| Co-parents/siblings/grandparents, milestones, history/undo, duplicates, divorce | Existing reviewed workflows | Preserve canonical behavior; separate component and service modules, test each. |
| Admin approval, member roles, export/import and privacy | Existing owner/contributor, scoped access and structure-only recovery | No React write path; existing backend unchanged. Review approval atomicity and permissions before enabling. |
| Optional blood/contact fields | Not in live schema | Fictional discard-only form and informational ABO/Rh guide; proposed private contact / consent-controlled family blood-group design. No actual user data or eligibility decision. |
| Build and deploy | GitHub Pages deploys only root dist | Isolated Vite client build tested; no workflow, Pages target, database or native change. Deploy React only after explicit parity/QA approval. |

## Next migration slices
1. Actual visual/browser comparison, exact animated ribbon and card interactions, global views.
2. Port read-only Supabase auth/snapshot/portrait transport with disposable authorized integration tests; no broadened permissions.
3. Port existing forms, admin approvals, history, search, milestones and recovery individually; test failure, permissions, atomicity and no unintended changes.
4. Review optional profile data model separately. Only after approved migration and explicit acceptance, switch Pages build source.
