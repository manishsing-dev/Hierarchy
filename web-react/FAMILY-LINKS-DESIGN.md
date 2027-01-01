# Named linked families: view versus independent workspace

The requested experience is a family-first tree rather than a single sprawling graph. The visible link belongs to a real shared member, not a guessed surname or artificial person.

## Current safe increment
- Add connection / member menu → Link a family. With recorded parents, make a named parental-family shortcut. The destination traverses the known ancestors and their descendants, stopping at the shared member; the spouse remains a boundary card. No duplication, relationship mutation, record deletion, or extra database call.
- A proposed partner-family main view is offered only if there is a reciprocal partnership and an unambiguous household, with no linked roots visible there. The user explicitly chooses it. All relatives remains the separate complete view.
- On legacy web, save only opaque bridge IDs in a per-account/project browser preference. Labels are derived from the verified member snapshot; no names, photos, contacts, or tokens saved by this feature. React QA keeps these shortcuts in memory pending account-persistence parity.
- The user can add a missing parent with the existing member workflow, then create the shortcut. Removing a shortcut never removes the member or a biological relationship.

## Next architecture, if independent management is required
A saved view is **not** a separate database workspace or a permission boundary. For named independent families and delegated managers, use explicit families, person-to-family membership and family-to-family bridge records (one canonical person where sharing is authorized). Store a narrow, accepted link rather than automatically merging two groups. Define per-family owner/manager/viewer access, invitation and acceptance, link/unlink rules, provenance and audit, and behavior when two families disagree over edits to a shared person. Give each family a scoped snapshot, private portrait and private-contact rules; no ambient global access through an ID or URL. Never silently move or duplicate existing family records. Prepare a dry-run of suggested family membership, let the owner review, and test cross-family denial, revocation, orphan prevention, history and clean rollback with disposable data before any migration.

Decision required: whether the near-term goal is separate canvases inside the existing authorized family graph, or fully independent named families with distinct managers and access. Only the former is implemented. Do not deploy new access policies or migrate live data without explicit approval.
