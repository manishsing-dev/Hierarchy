# Hierarchy Native Android — development preview 0.3
Native Kotlin Android application, with no WebView, JavaScript runtime or Node.js runtime.
Visual source: Hierarchy web commit b08a7de69c4e0a193fe4f42203a4001c6148fc31 (published).
The web app and its Supabase schema are unchanged. The Android client uses the same public client configuration and existing user-scoped RLS/RPCs. No service-role key, admin API, real family data or credentials are included.

## What this first preview implements
- Native canvas with generation rows, the web layout formulas, curved converging/branching gradient ribbons, linked partner rings, portrait/monogram cards, selectable cards, drag, pinch zoom, fit, focus and trace.
- Tree-first top controls and bottom navigation; search, native member details, relations, timeline (birth/death), and gallery list; dark/light theme and palette controls.
- Explicit fictional offline sample, no writes to the server in sample mode.
- Existing email/password sign-in, authorized workspace membership role check, single tree snapshot RPC, private portrait downloads with user JWT; in-memory sessions/photos only.
- Owner-only basic add/edit forms via the existing atomic save RPC; contributor access is read-only in this preview. The client refreshes/rechecks anchor/profile before a save. The server has no atomic revision compare-and-swap, so a concurrent edit between check and write remains a known limitation.

## v0.3 Family Studio
- Native owner workflows for linking existing parents, children, partners, selected-shared-parent siblings, and grandparents through a known parent. Local review preserves existing connections; existing atomic RPCs and RLS independently enforce valid relationships.
- Private Android document-photo picker, bounded decode and downscaling, JPEG re-encode to at most 1 MiB, metadata removed, unique private object path, no overwrite or automatic removal of old portraits. Failed/uncertain writes are not retried or cleaned up destructively. New upload can remain unreferenced if the DB save fails; no orphan deletion yet.
- Portrait loading uses a separate bounded executor with immutable current-user token; it cannot block the edit worker; in-flight requests are deduplicated and invalidated on sign-out. Current cache and visible-loaded UI update; no broad storage permissions.
- Native milestone exact-date CRUD with annual dates and edit/removal version check on updated_at; role-gated lookup, former-partnership history with explicit separation/divorce, child links preserved. Summary history plus server-protected eligible latest-profile undo. Matching-name duplicate review requires explicit retained/duplicate choice and confirm; server rejects conflicts, merges cannot automatically be undone.
- Form includes terms, independent generation and duplicate warning, connected generation stays server-derived. Real account permissions unchanged; contributor remains read-only in the native preview. No live family data is used in testing.
- Transport tests use a local fixture injectable in tests only, checking exact request shape and no accidental owner write by contributors. Disposable PGlite verifies the existing migration/RPC contracts and stale event timestamp edit/remove denial.

## Parity gates still needed
Native physical visual and live integration acceptance, polished full accessibility, precise web animation texture parity, contributor request/approval/admin access, invites and signup/reset, realtime, full backup/restore and safer orphan portrait cleanup. No app changes to the actual family tree have been made in tests. Native v0.2 visual feel was positively reviewed by the owner; v0.3 has not yet been tested on a physical handset. This is a QA preview, not a production-ready claim.

## Build
JDK 17, Android SDK 36, Gradle 8.13, AGP 8.13.1, Kotlin 2.1.20.
Open the directory in Android Studio, or use:
  gradle :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
The signed QA test APK is a separately installed package com.manish.hierarchy.nativeapp.
No hosted workflow is triggered by the local build. Never add personal credentials to source or logs.

## v0.2 premium motion pass
- Native ambient/glass surfaces, icon-drawn toolbar, labeled gradient dock, expanded-tree mode and portrait grid.
- Native arc carousel using the original web arc geometry, swipe/drag/prev-next, selected portrait motion, expanded person cards and native slide-up profile.
- Flowing 15-stop ribbon gradients modeled on the website, precomputed paths and visibility culling, motion opt-out; no backend contract or schema change.
- Preserved camera pan/zoom across view switches, tap-to-expand and double-tap/pinch zoom.

The visual parity fixture in parity/web-layout-golden.json is generated from the exact web source using fictional IDs:
  node parity/extract-web-layout.cjs PATH/TO/dist/app.js

The fallback build script creates an unsigned, aligned APK with the same official compiler and SDK. It requires external signing and runs no live cloud operations. For QA, only use a dedicated, protected signer.

Run the disposable SQL contract test from the repository with the existing locked web test dependencies installed: node android-native/parity/check-family-contracts.mjs. The optional HIERARCHY_MIGRATIONS and PGLITE_MODULE environment variables identify only the local disposable fixture sources. No service account or live project is used.

## Dev follow-up (not in the signed v0.3 APK)
Expanded Tree Tools includes direct searchable member discovery, a clearer carousel label, a result count and empty-state hint, and generation disambiguation. Search is local/read-only. Kotlin compile and 49 JVM tests passed; actual handset navigation, large fonts and TalkBack remain unverified. Existing v0.3 QA receipt describes the previous signed APK, not this source-only change.

## Web linked-family views (1 January)
The linked-tree sidebar and portal navigation are web-only. Native v0.3 retains the historical b08a7de geometry and its existing golden fixture; it does not yet implement the newer bottom-up web layout or linked-family views. The extractor supports the web full-tree projection for comparison without regenerating the historical fixture. Do not claim current web/native visual parity or promote the native APK based on this web-only work.
