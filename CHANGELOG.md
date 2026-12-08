# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.2] - 2026-12-08

### Documentation

- **Quick Start:** Added a `Quick Start` section to the README (subsection of Installation) covering the complete first-run workflow: `init` → `scan-zod` → `discover` → manual review/transfer from `rules.config.json.suggested` → `validate` → `generate`. Includes an explicit note that `discover` writes `rules.config.json.suggested` and does not modify `rules.config.json`, and a security note about `discover` default `allow` flags for dynamic and static document paths.
- **`scan-zod` / TSX:** Corrected the `scan-zod` documentation. The default pattern is now documented as `**/*.{ts,tsx}`; TSX support was already present in the published CLI but the README previously described `.ts`-only scanning. Updated command syntax, examples, and the `Found 0 Zod schemas` troubleshooting entry. `.ts`-only narrowing examples remain documented explicitly.
- **Workflow:** Aligned Section 10 (`Workflow`) with the Quick Start. Option B now includes `init` when `rules.config.json` does not exist and clearly documents the manual review and transfer from `rules.config.json.suggested` into `rules.config.json`. Renumbered the PowerShell examples in `Review and roll out`.
- **Repository references:** Renamed repo references from `firestore-rules-generator-cli` to `firestore-rules-cli` in Installation, Troubleshooting, and Testing; removed the now-obsolete note about the repo name differing from the npm package name.
- **Cross-references:** Fixed Section 3 cross-references in Troubleshooting and Testing (`Option B in Section 3` → `_Local development_ in Section 3`).
- **Outdated statements:** Removed the troubleshooting claim that `.tsx` files are "currently not matched" by `scan-zod`.

## [1.1.1] - 2026-12-07

### Fixed

- **`package.json`:** Added the missing MIT `license` field.

## [1.1.0] - 2026-12-05

### Added

- **Reference Project Compatibility Testing:** Added a new section to the README documenting how to validate the CLI against real-world projects (ChronoCraft, VitalTrack, DueIt).
- **Collision Warnings:** The discovery engine now emits a warning when different dynamic collection names meet at the same path position.
- **Factory Substitution:** The discovery engine now resolves chained factory substitutions up to a bounded depth.

### Fixed

- **`uid` Parameter Merging:** Fixed a bug where `{uid}` would win over a more descriptive parameter name like `{userId}` during path merging.
- **Malformed Paths:** `buildTree` now safely warns and skips empty or odd-length paths instead of crashing or silently building a partial node.
- **`detectOwnerField`:** Simplified the function to accurately reflect its behavior in the generated config.

### Documentation

- Clarified `allow`-flag defaults for static and dynamic paths.
- Expanded the "What it does not do" section to cover dynamic collection name collisions.
