# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
