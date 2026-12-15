# Dependabot Security Assessment

Last reviewed: 2026-12-15

## Purpose

This document records known security vulnerabilities that are intentionally
not patched at the time of review.

Each entry documents:

- The affected dependency and security advisory.
- The potential impact and conditions required for exploitation.
- The assessed risk for this project.
- Why an immediate patch is not applied.
- Conditions that would trigger a reassessment.

This document does not imply that the project is free of vulnerabilities.
Risk acceptance is temporary and must be reviewed when dependency updates
or new security information become available.

---

## Open Vulnerabilities

### GHSA-c6wh-w8c3-cv3g — glob

| Property                   | Assessment                                             |
| -------------------------- | ------------------------------------------------------ |
| Package                    | glob                                                   |
| Affected versions          | <= 14.0.5                                              |
| Severity (GitHub Advisory) | Moderate                                               |
| Project impact             | Low                                                    |
| Dependency type            | Transitive development dependency                      |
| Dependency path            | eslint → file-entry-cache → flat-cache → rimraf → glob |
| Status                     | Accepted temporarily                                   |

**Description**

An absolute `ignore` pattern can be silently bypassed when the `root` or
`cwd` path contains braces.

This can cause files that should have been ignored to be processed.

**Conditions for exploitation**

The affected behavior requires:

- An absolute `ignore` pattern.
- A `root` or `cwd` path containing braces.
- The vulnerable glob implementation to process the affected pattern.

**Project-specific assessment**

The affected dependency is introduced through ESLint and is only part of
the development toolchain. It is not a direct runtime dependency of FRCLI.

The current ESLint configuration uses relative ignore patterns:

- `dist/`
- `node_modules/`
- `tests/fixtures/`

The current project path also does not contain braces.

Therefore, the documented vulnerability conditions are not present in
the currently observed project configuration.

The vulnerability could nevertheless become relevant if the execution
environment or ignore configuration changes.

**Reason for not patching**

The current `npm audit` report offers a fix only through:

`npm audit fix --force`

This would introduce ESLint 10.17.0, a major-version upgrade.

Such an upgrade requires additional compatibility verification and
potential ESLint configuration changes.

An uncontrolled major-version upgrade solely to eliminate this
transitive vulnerability is not justified by the currently assessed
project impact.

No compatible fix has been identified in the current dependency tree.

**Mitigation**

- Keep ESLint ignore patterns relative.
- Avoid running the affected tooling from project paths containing braces.
- Do not use `npm audit fix --force` without a separate compatibility review.
- Reassess the vulnerability when compatible dependency updates become
  available.

**Reassessment triggers**

- A compatible ESLint update resolves the vulnerable dependency.
- The project adopts absolute ignore patterns.
- The execution environment uses paths containing braces.
- The advisory receives updated impact or exploitation information.

---

## Risk Summary

| Advisory            | Package | npm Severity | Project Impact | Status               |
| ------------------- | ------- | ------------ | -------------- | -------------------- |
| GHSA-c6wh-w8c3-cv3g | glob    | Moderate     | Low            | Temporarily accepted |

The current audit reports five vulnerability findings, all originating
from the same `glob` advisory.

There are currently no remaining high-severity findings in the reported
dependency audit.

---

## Review Policy

This assessment must be reviewed:

- When Dependabot reports new security vulnerabilities.
- When affected dependencies are updated.
- When the project configuration or execution environment changes
  in a way that could affect exploitability.
- During regular dependency maintenance.

Accepted vulnerabilities must not be treated as permanently resolved.
