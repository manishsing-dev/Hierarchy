# Hierarchy migration feature inventory

Baseline: published legacy 9749e08 (plus the separately requested doubled generation gap and card variants retained in the legacy source candidate). No production migration in phase 1. A successful build means only the listed React foundation works, not that all existing account and data features have been replaced.

| Area | Existing legacy | React phase 2 / acceptance remaining |
|---|---|---|
| App shell, light/dark/system | Present | React components and shared tokens; theme change smoke tested. Whole visual comparison in actual browser pending. |
| Member geometry and generation spacing | Bottom-up placement, 276×416 portrait-first cards; larger horizontal and vertical gaps | Exact synthetic box/size comparisons against updated legacy; 336 row gap; no native geometry change. |
| Family graph, home and linked branches | Main suggestion, local saved home, all, parent/child portals, shared IDs | Pure graph port tested across every fictional root; main, back, all and branch projection tested. Explicit named parental links, shared person boundary, main canvas exclusion even from the unscoped view and scope-aware search tested; React home and saved links are session-only. Legacy account-scoped browser preferences still need parity. Separate database family permissions are not implemented (see FAMILY-LINKS-DESIGN.md). |
| Drawer/full canvas/mobile | Existing right drawer, full canvas and mobile | Genuine independent React canvas, preserved primary mount, unique SVG IDs, mobile full navigation tested. Actual narrow/desktop browser and touch acceptance pending. |
| Cards, portraits and visual variants | Photo-first, private signed photos, colors, new male/female/neutral/memorial patterns | Reusable portrait-first MemberCard and variants; uncluttered icon placeholder when no image, role/date and actions below photo; read-only QA signs referenced member paths, rejects substituted URLs, and uses placeholders on failure. Actual private photo decode/network and matching card expansion pending. |
| Connectors & viewport | Matte animated canvas ribbons, pan/pinch/zoom/fit/trace | Pure edge geometry, static SVG ribbons and viewport controls. Animation texture, culling, inertia, real touch/drag and relationship trace parity pending. |
| Member search, list, relationships, timeline and gallery | Existing global views and filters | Family sidebar search and read-only profiles; full global pages and filters pending. |
| Right-click, edit, delete, add, photo uploads | Existing role-checked modal/confirmation workflows | Read-only foundation; do not add fake controls that imply writes. Port exact workflows, validation, duplicate checks and photo optimizer before migration. |
| Auth, signup, recovery, invite, sessions and realtime | Existing authorized Supabase client | Opt-in read-only QA auth and snapshot adapter tested with mocks, server-role checks, sign-out and stale-response isolation. Real disposable-project access, recovery/invite/registration and realtime remain pending; no live access authorized. |
| Co-parents/siblings/grandparents, milestones, history/undo, duplicates, divorce | Existing reviewed workflows | Preserve canonical behavior; separate component and service modules, test each. |
| Admin approval, member roles, export/import and privacy | Existing owner/contributor, scoped access and structure-only recovery | No React write path; existing backend unchanged. Partnership episode v2 pure domain prototype documented; the live one-current-partner schema remains unchanged. Review approval atomicity and permissions before enabling. |
| Optional blood/contact fields | Not in live schema | Fictional discard-only form and informational ABO/Rh guide; proposed private contact / consent-controlled family blood-group design. No actual user data or eligibility decision. |
| Build and deploy | GitHub Pages deploys only root dist | Isolated Vite client build tested; no workflow, Pages target, database or native change. Deploy React only after explicit parity/QA approval. |

## Next migration slices
1. Actual visual/browser comparison, exact animated ribbon and card interactions, global views.
2. Complete disposable-project acceptance of the mocked read-only Supabase auth/snapshot/portrait adapter, then realtime and existing auth flows; no broadened permissions.
3. Port existing forms, admin approvals, history, search, milestones and recovery individually; test failure, permissions, atomicity and no unintended changes.
4. Review optional profile data model separately. Only after approved migration and explicit acceptance, switch Pages build source.

New portrait-first web styling is intentionally isolated from historical native layout fixtures. The compiled UI suites verify structure and action placement; actual browser visual review remains pending. See PARTNERSHIP-V2-DESIGN.md for the multi-partner model prototype and migration gates.
