# Hierarchy — LIFE_NOTES

Read this file before starting a project session. Update decisions, evidence and next steps after each task. Keep personal family data, credentials, private account details and signing material out of the repository. The success measure is useful, trusted repeat use, not feature count.

## Product and audience
Hierarchy is a private family workspace: a visual generational tree, relationships, portraits, dates and family stories. Primary audience: family members who want to find, understand and maintain relationships, including less technical relatives. Product direction is confirmed: one private family first, with room to expand later. The specific usability and retention hypotheses still need validation with consenting family members. The strongest differentiator today is relationship-aware placement with a tree-first native experience; the native and web clients share the existing authenticated backend.

## Decisions and why
- Start with one family's private workspace. Prioritize simple navigation, accurate relationships, understandable recovery and a reason to revisit. Keep domain logic and client boundaries reusable, but defer multi-family tenancy, account expansion and database changes until there is a demonstrated need and a separately reviewed plan.
- Preserve the approved native v0.2 visual baseline in subsequent releases; improve discovery and reliability before adding more screen chrome.
- Keep pure native Kotlin on Android; no WebView. Existing web app stays a separate client.
- Use a development → QA → production path. Local, disposable tests first. Ask before major features, design changes, new costs, deletion, live app, security or real user data changes.
- Do not present a tree structure export as a complete recovery backup. No change to restore behavior, backend, permissions or live data without separate review.
- Retain fresh-state checks before relationship/profile writes; reducing request count must not remove the concurrency guard.
- Never collect product analytics or share family content unless separately approved. Use fictional samples and voluntary, anonymized usability observations.

## Baseline (31 December 2026)
- Web baseline `b08a7de69c4e0a193fe4f42203a4001c6148fc31` (main/QA); web Pages passed previous exact deployment check.
- Android baseline `6b30b4e4bda150b9be5d7f05fa43377a092889b2` (dev), signed v0.3 Family Studio; previous 45 JVM tests and disposable migration contracts passed. Actual v0.3 handset acceptance pending; v0.2 look previously approved.
- Reviewed README, native source, commit history and issue search (no issue records returned). Fresh local web regression suite passes with synthetic PGlite and JS DOM. No live account or family records accessed.

## Current weaknesses and task order
1. Recovery clarity: existing export has profiles, links and portrait references, not image bytes, dates, former partnerships or history. Restore can reject omitted records referenced by newer data. First clarify words, test invalid/cancelled files with a mock, and separately design full recovery.
2. Find a person: improve direct search in expanded tree and accessible controls, keep the carousel. Validate on a small handset with large text, TalkBack and reduced motion; full Canvas accessibility needs further design.
3. Confidence and parity: test native cold start, search, detail, back, relationship creation, milestones, offline/error and portrait loading. Physical real-user validation only with consent. Contributor administration and invitations need deliberate parity review. Measure latency and errors before optimization.

## Ideas worth validating (not promises)
| Idea | Problem and smallest test | Value, effort, risk, success |
| --- | --- | --- |
| **Recommended: Family dates & return path** | Existing birthday/anniversary list can be hard to rediscover. Test a date-focused entry point or an upcoming-events card in the fictional workspace, without notifications. | Useful reason to revisit; small effort, risk of clutter or unwanted memorial prominence. Measure whether users find the next date without coaching and voluntarily return to it. |
| One-tap explain a relationship | Unfamiliar relatives are hard to place. Prototype clear human-readable path from a selected person to another using existing graph/path. | Saves family explanations; medium effort, risk of inaccurate kinship in blended/ambiguous relationships. Test known fictional cases and whether users correctly interpret the path. |
| Bold: Guided family-story preservation | Family history is scattered across people and memories. Prototype a private, consent-first story collection with a fictional interview, attribution and review, no real uploads. | A reason to return across generations; high effort, privacy and sensitive-content risk especially for living relatives. Measure completed story drafts and willingness to revisit/share with explicitly chosen relatives; no automatic publication. |
Alternatives rejected for now: a social feed (privacy and noise), a leaderboard (incentivizes quantity over accuracy), automatic inferred family links (dangerous assumptions). The dates idea is recommended because it builds on existing capability, but first fix baseline usability. Ask before implementing significant new features.

## Open questions
- What task should a less technical relative complete without help? First test finding a person and understanding their place in the tree using a fictional workspace.
- Does v0.3 work smoothly on the physical phone in the offline sample and the owner's authorized workspace?
- Is a full encrypted recovery/restore feature a priority? Define scope and approval before changing data handling.

## Task log
### 31 December — clarify tree structure import and export
- Problem: ambiguous backup labels could give an owner false confidence and careless import could replace profiles. Use explicit scope, an honest warning in settings/duplicate review and confirmation; selected-file reset allows retry after cancellation or invalid input. No changes to RPC behavior, migrations, permissions or live data.
- Attacked actual UI code through a synthetic small-screen DOM fixture: no file, invalid JSON, missing parent, valid file with cancellation, same file repeated; no mocked replacement was called. All existing web regression cases and syntax checks pass.
- Ran existing migrations with fictional data: omission of a person linked to a newer milestone/former partnership rejects and rolls back all rows and history. An older structurally valid file can reinstate a former partner as current while the former-partnership record remains. This was reproduced in a disposable rollback transaction, not on a real workspace. A full recovery preflight/restore policy remains a separate decision; do not imply this warning is a technical prevention. Await approval before changing live or data-handling behavior.
- Next safe task: direct member search in expanded native tree, without new chrome. Handset and assistive-tech QA remain pending.

### 31 December — native member discovery
- Added a direct Search members action in existing Tree Tools, including expanded mode. The carousel stays the same, with a clearer Browse members control. Search shows match count, empty hints and generation to distinguish duplicate names; it accepts multi-word, case-insensitive names, relationship or generation queries. Uses an ordinary native ListView and existing profile route; no network request or new persistent chrome.
- Verified all Kotlin production files compile against verified Android 36 SDK with Kotlin 2.1.20 / JDK 21 targeting JVM 17; 49/49 JVM tests passed including 4 discovery tests (blank, case, duplicate, Unicode, no result and 1,000-member input). This is source/compile QA, not a signed new release. Existing v0.3 APK remains the device test target. No runtime or accessibility test on an actual phone was possible here.
- Next: physical sample search, profile/back, TalkBack, large text and reduced motion. Consider virtual person nodes for Canvas separately; not claim complete accessibility. Await real-account acceptance before release promotion. Until then prioritize the next project (Perfect Camera), without losing these gates.

### 31 December — family-first product decision
- Confirmed single-family-first, with room to expand later. Preserve the existing private-workspace architecture and both clients; do not add tenancy complexity speculatively.
- Near-term acceptance: a less technical relative can find a person, open their profile, navigate back and understand a relationship without coaching. Test with fictional data and optional, consented feedback. Improve existing dates discovery only after baseline usability is demonstrated. Broader family-story and multi-family features remain proposals.
- Documentation-only update; no app behavior, database, permissions, live deployment or personal records changed. Signed v0.3 and handset QA remain unchanged.

### 1 January — linked family views (web, phase 1)
- Owner approved focusing connected family branches and requested a sidebar. Added a session-only read-only graph projection, not a separate database family. All relatives remains the default; choose any recognized person as a starting point in Families. Show their recorded descendants and spouses, while off-view parent ancestry and other descendant branches are reachable by arrow/count portals or the sidebar. Shared bridge records are never cloned; the parent-family branch stops expanding through the bridge to avoid dragging the original lower branch back into the canvas. A trail restores the previous view/camera; global search can return to the full tree, center the target and preserve a return path; trace uses the full tree. No guessed surname-based family splitting, no data storage, no permission changes.
- Reconciled dev with latest main c53776b (the existing bottom-up layout, ribbons, portrait optimization and form changes), retaining the native source and prior recovery warnings. Explicitly kept main/QA unchanged. Native v0.3 historical golden geometry remains unchanged; current web feature is not yet ported to the native runtime.
- Tested synthetic maternal/paternal and half-sibling graphs, shared bridge identity, parent and descendant portals, orphan/missing root, cycles, live-added relatives, mobile sidebar close, desktop sidebar retain/collapse, search across scope, back, whole-graph trace, and sign-out clearing. Full locked PGlite + JSDOM regression suite and JS syntax checks passed. Browser executable unavailable in this environment (exit 127); real-browser visual and touch acceptance not yet performed. No actual family data used and no database or live deployment touched.
- Next: review actual desktop/mobile visuals with fictional data and the owner's desired family starting points. Branch names saved across sessions and branch manager roles/permissions are a separate reviewed phase; the existing owner/contributor policy is not branch-scoped. No silent access changes.

### 1 January — member-card context actions (web)
- Added an anchored right-click menu on member cards and a small More actions trigger (selected, hover, or keyboard focus). Shift+F10/ContextMenu, arrows/Home/End, Escape, outside click, resize and sign-out are handled. Popup stays within the viewport; no change to canvas layout or graph data. Actions are profile, focus, family view, add relative, edit, portrait picker, partnerships, owner color, and delete/removal request, as appropriate to existing role. Current permission and target are rechecked before dispatch.
- Reuse existing edit modal, photo optimizer, quick connect and deletion handlers. Opening/right-clicking does not write. Delete asks the existing explicit owner confirmation (or contributor request confirmation); cancellation returns to the card. Owner/contributor request paths and read-only suppression were exercised with fictional mocked records; no actual member removed or image uploaded. Locked PGlite suite, 13 Node tests, existing recovery/linked family and expanded JSDOM action tests passed; all frontend syntax checks and full-tree extraction passed. Real mouse/touch visual acceptance still pending. Source-only dev; live branch held pending approval.
