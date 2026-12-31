# Hierarchy Native Android — development preview 0.2
Native Kotlin Android application, with no WebView, JavaScript runtime or Node.js runtime.
Visual source: Hierarchy web commit b08a7de69c4e0a193fe4f42203a4001c6148fc31 (published).
The web app and its Supabase schema are unchanged. The Android client uses the same public client configuration and existing user-scoped RLS/RPCs. No service-role key, admin API, real family data or credentials are included.

## What this first preview implements
- Native canvas with generation rows, the web layout formulas, curved converging/branching gradient ribbons, linked partner rings, portrait/monogram cards, selectable cards, drag, pinch zoom, fit, focus and trace.
- Tree-first top controls and bottom navigation; search, native member details, relations, timeline (birth/death), and gallery list; dark/light theme and palette controls.
- Explicit fictional offline sample, no writes to the server in sample mode.
- Existing email/password sign-in, authorized workspace membership role check, single tree snapshot RPC, private portrait downloads with user JWT; in-memory sessions/photos only.
- Owner-only basic add/edit forms via the existing atomic save RPC; contributor access is read-only in this preview. The client refreshes/rechecks anchor/profile before a save. The server has no atomic revision compare-and-swap, so a concurrent edit between check and write remains a known limitation.

## Parity gates still needed
Not yet feature-complete: precise native visual acceptance, complete animation/texture parity, multiple photo uploads/editing, existing-link shortcuts, sibling/grandparent workflows, separation/divorce, milestones, history/undo, duplicate review, access-request/approval/admin, invites and registration/reset, realtime subscription, safe tree export/import and complete accessibility. No live database test records were created. No physical handset visual comparison has been completed. The app is not a production release.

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
