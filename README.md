# Hierarchy

A responsive, private family-tree web app. It uses a static HTML/CSS/JavaScript interface and a hosted PostgreSQL backend with authenticated access. No sample family records are included.

## Features

- Dynamic generations based on actual parent–child and partner relationships, with transactional creation, editing, linking, and restore.
- Add or link relatives through direct, sibling and grandparent shortcuts. For a new child, both current parents are selected by default, with clear opt-out. Existing second-parent links require confirmation.
- Reviewed duplicate warnings and conservative, owner-confirmed merging; conflicts preserve the original records.
- Former partnerships (divorce/separation) are recorded without removing parent–child links.
- Exact-date family milestones, optional annual recurrence, and a private owner-only change history with limited safe undo.
- Compact mobile Tools and navigation popovers, larger family cards, more generation spacing, original theme and tree navigation, and private portraits up to 1 MB.
- Existing approval workflows, gallery, timeline, appearance and member carousel are preserved. No outside reminders, automatic merge, or fabricated dates.

## Development and release

The web assets are in `dist/`. The deployment workflow runs JavaScript syntax checks, locked synthetic PostgreSQL regressions, and DOM interaction fixtures before publishing only the static assets.

Run `npm ci --prefix tests --ignore-scripts` followed by `npm test --prefix tests`. The tests use disposable synthetic records and do not connect to the live database. Apply the versioned migrations in `supabase/migrations/` in order through an authorized deployment flow, before deploying dependent assets. Never commit credentials or private family data. Tree structure export contains profiles, links and portrait references only, not photo files, milestones, former partnerships or history. Import replaces the tree structure, not a full family backup; dependent records may prevent replacement. Review before any real import.

See [LIFE_NOTES.md](LIFE_NOTES.md) for the product direction, decisions, QA evidence and next steps.
