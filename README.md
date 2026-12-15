# Firestore Rules CLI — README

`frcli` scans Zod schemas marked with `@AppSec` and generates Firestore rules from them. The focus is on **predictability**: better to mark a field as "must be checked manually" than to generate a rule that silently pretends to be correct.

The CLI does not replace Cloud Functions. It produces a starting point that forces the user to think about trust boundaries and business logic.

---

## Table of Contents

1. [What the CLI does](#1-what-the-cli-does)
2. [What the CLI does not do](#2-what-the-cli-does-not-do)
3. [Installation](#3-installation)
   - [Quick Start](#quick-start)
4. [Commands](#4-commands)
5. [`rules.config.json` — Format](#5-rulesconfigjson--format)
6. [`.zod-mapping.json` — Format](#6-zod-mappingjson--format)
7. [Automatically recognized Zod patterns](#7-automatically-recognized-zod-patterns)
8. [Zod patterns that must be checked manually](#8-zod-patterns-that-must-be-checked-manually-requiresmanual)
9. [Generated Firestore rules — structure](#9-generated-firestore-rules--structure)
10. [Workflow](#10-workflow)
11. [Important notes before deploying](#11-important-notes-before-deploying)
12. [Troubleshooting](#12-troubleshooting)
13. [Feedback & Bug Reports](#13-feedback--bug-reports)
14. [Testing](#14-testing)
15. [.gitignore](#15-gitignore)
16. [Project tree](#16-project-tree)
17. [License](#17-license)

---

## 1. What the CLI does

- **Discover**: scans source files for Firestore `doc()` / `collection()` calls via `ts-morph`, extracts the collection hierarchy, and writes a suggested config to `rules.config.json.suggested`. Schemas carrying an `@Collection` tag are auto-assigned; every other collection gets `REPLACE_WITH_SCHEMA_NAME`.
  For dynamic-document collections, `read` is set to `true` and all other flags to `false`. Static document paths and collections below a dynamic collection segment default to all flags `false` and are listed separately for manual review.
  Does **not** overwrite `rules.config.json`. At the end of each run it lists every schema from `.zod-mapping.json` with its `@Collection` target (if any).
- **Scan**: finds exported variables with the `@AppSec` JSDoc tag, parses their initializer via `ts-morph`, and extracts type, required status, nested objects, `min`/`max`, `regex`, `enum`, `nullable`, and `strict`.
- **Validate**: checks that all schemas referenced in `rules.config.json` exist in the mapping. On failure it prints the full collection path for each missing schema and lists all available schemas. Collections without a `schema` field trigger a warning, not an error.
- **Generate**: produces a `firestore.rules` file with:
  - `isSignedIn()` and `isOwner(userId)` helpers
  - a `match /security/{document=**}` deny block
  - nested `match` blocks matching the config hierarchy (any depth)
  - per collection: `hasRequired_<Schema>()` with type checks, `min`/`max`, `regex`, `enum`, and `nullable`
  - `allow` lines for `read`, `list`, `create`, `update`, `delete`
  - a `REQUIRES MANUAL` comment block above each `match` when the schema is `strict` or contains `requiresManual` fields

All generated comments are ASCII so they remain readable in any console and any CI log.

---

## 2. What the CLI does not do

- **Does not translate business logic.** `.refine()`, `.superRefine()`, `.transform()`, `z.email()`, `z.url()`, `z.uuid()`, etc. are marked as `requiresManual` and commented in the output. The user implements them themselves.
- **Does not generate `hasOnly` automatically.** `.strict()` schemas receive a commented-out suggestion that the user must consciously activate.
- **Does not guess server fields.** Fields not in the Zod schema (e.g. `createdAt`, `updatedAt`, `uid`) do not appear in the rules. With `.strict()`, the user must add them manually to the `hasOnly` whitelist.
- **No cross-document checks.** Rules such as "`projectId` must exist in `Projects/{projectId}`" cannot be expressed with Firestore rules alone.
- **Not a Cloud Function replacement.** If the actual validation runs in Cloud Functions (the Admin SDK bypasses the rules entirely), the generated field checks are redundant. See Section 11.
- **`discover` only auto-assigns schemas when the schema carries an `@Collection` tag.** Without the tag it falls back to `REPLACE_WITH_SCHEMA_NAME` and the user assigns manually. The `@Collection` value is a collection _name_ (`Posts`), not a path (`Posts/{postId}`); `discover` matches it against every node in the discovered tree, at any depth. `@Collection` does **not** change the discovered tree structure — that still comes from the `doc()` / `collection()` calls. It only decides which schema is attached to a node with that collection name. See §4 _Marking a schema with `@AppSec` and `@Collection`_.
- **`discover` uses the parameter names found in code.** If your code uses `post.id`, the suggested path is `Posts/{id}`. If it uses `targetDay`, it is `WorkHours/{targetDay}`. The tool does not guess semantic names — rename them in `rules.config.json` if you prefer different identifiers. Firestore only cares about structure, not parameter names.
- **`validate` only checks one direction.** It verifies that every `schema` referenced in the config exists in the mapping. It does **not** verify that every collection in your source code is present in the config. That direction is the responsibility of `discover` and manual review.
- **No `customChecks` support.** The field is currently not processed. Custom conditions must be added manually to the generated file.

---

## 3. Installation

Prerequisite: Node.js >=22.12.0, a project with `tsconfig.json`.

`frcli` is distributed via npm. Install it as a devDependency in your target project:

```powershell
cd C:\Path\to\my-project
npm install --save-dev firestore-rules-cli
```

### Local development

If you want to work on the CLI itself, or test local changes before publishing, use this setup instead:

```powershell
# 1. Clone and build the CLI
cd C:\Path\to
git clone https://github.com/John-CFO/firestore-rules-cli.git
cd firestore-rules-cli
npm install
npm run build

# 2. Register the global bin
npm link

# 3. Link it into the target project
cd C:\Path\to\my-project
npm link firestore-rules-cli
```

**Note:**
`npm link` creates a symlink, so a rebuild in the CLI repo (`npm run build`) is immediately visible in the target project.

To remove the link later:

```powershell
cd C:\Path\to\my-project
npm unlink --no-save firestore-rules-cli
cd C:\Path\to\firestore-rules-cli
npm unlink -g firestore-rules-cli
```

### Install `firebase-tools` locally (for the deploy workflow)

The CLI itself does not need `firebase-tools`, but the workflow in Section 10 does. Install it once per target project:

```powershell
cd C:\Path\to\my-project
npm install --save-dev firebase-tools
```

A local install pins the version in `package.json` and makes `npm exec -- firebase ...` find the binary reliably. Don't rely on a global install.

### Verify installation

From the target project:

```powershell
npm exec -- frcli --help
```

If you used the local development setup, you can also run it directly from the CLI repo:

```powershell
cd C:\Path\to\firestore-rules-cli
node dist/cli.js --help
```

### Quick Start

```powershell
# 1. Create a config template (only if rules.config.json does not exist)
npm exec -- frcli init

# 2. Scan all @AppSec schemas into .zod-mapping.json
#    @AppSec marks a Zod schema for scanning.
#    The optional @Collection tag lets discover auto-assign it.
#    See "Marking a schema with @AppSec and @Collection" in Section 4.
npm exec -- frcli scan-zod

# 3. Discover Firestore collection paths
npm exec -- frcli discover

# 4. Review rules.config.json.suggested, assign or verify schemas, adjust allow flags.
#    discover writes rules.config.json.suggested and does not modify rules.config.json.
#    Then manually transfer the reviewed configuration into rules.config.json as described in the Workflow section.
#
#    Security note:
#    Dynamic document collections default to read: true.
#    All other permissions default to false.
#    Static paths and collections below a dynamic segment default to all flags false.
#    Review these defaults carefully before transferring the configuration.

# 5. Validate the final configuration
npm exec -- frcli validate

# 6. Generate Firestore rules
npm exec -- frcli generate
```

## 4. Commands

### `frcli init [-o rules.config.json]`

Creates a template for `rules.config.json` in the current directory. The template contains placeholder collection names and schema names; it is **not** a working config until you replace them.

### `frcli scan-zod [-p "**/*.{ts,tsx}"] [-o .zod-mapping.json]`

Scans TypeScript and TSX files for exported variables with the `@AppSec` JSDoc tag. Writes the result as `.zod-mapping.json` in the current directory.

- **Default pattern**: `**/*.{ts,tsx}` — relative to the current working directory.
- **Default output**: `.zod-mapping.json`.

The pattern is matched against the include set of `tsconfig.json`. Files excluded there (e.g. `node_modules`) are ignored.

**Examples:**

```powershell
# All .ts and .tsx files in the project root and subfolders, excluding node_modules
npm exec -- frcli scan-zod

# Only one subfolder, TypeScript only
npm exec -- frcli scan-zod --pattern "validation/**/*.ts"

# Same subfolder, including TSX
npm exec -- frcli scan-zod --pattern "validation/**/*.{ts,tsx}"

# Different output path using the default pattern
npm exec -- frcli scan-zod --pattern "**/*.{ts,tsx}" -o ./build/zod-mapping.json
```

Narrow the pattern to the folder that actually contains your `@AppSec` schemas — this makes the scan faster and avoids picking up unrelated schemas.

### `frcli discover [-p "**/*.{ts,tsx}"] [-o rules.config.json.suggested]`

Scans source files for Firestore `doc()` and `collection()` calls, extracts the collection hierarchy, and writes a suggested config.

- **Default pattern**: `**/*.{ts,tsx}` — relative to the current working directory.
- **Default output**: `rules.config.json.suggested`.

The command does **not** write to `rules.config.json` directly. It writes a `.suggested` file that you review and merge manually.

**What it extracts:**

- `doc(db, "Posts", postId, "Comments", commentId)` → `Posts/{postId}/Comments/{commentId}`
- `collection(db, "Posts", postId, "Comments")` → `Posts/{postId}/Comments`
- Paths are merged by collection name: `Posts/{id}` and `Posts/{postId}` become one node, preferring the more descriptive parameter name.
- Resolves document references passed to `doc(ref)`, including references created by `collection(...)`.
- Supports simple reference factory functions with a single direct return statement. Function parameters are substituted with the corresponding call arguments.
- Resolves variable references and nested reference factory calls within the supported resolution depth.
- Ignores method calls such as `db.doc()` and `db.collection()`. Only identifier-based `doc()` and `collection()` calls are considered.

**What it does not do:**

- Does not assign schemas unless the schema carries an `@Collection` tag. Untagged collections get `"schema": "REPLACE_WITH_SCHEMA_NAME"` and are listed under _Still needs manual schema assignment_. See §4 _Marking a schema with `@AppSec` and `@Collection`_.
- Does not set `allow` flags meaningfully. Dynamic-document collections default to `read: true`, all other flags `false`. Collections with a static document path (e.g. `Users/user-123`) and every collection below a dynamic collection segment default to all flags `false`. Both categories are listed separately in the run output and require manual review.
- Does not resolve wrapper functions like `fetchPostsApi(userId)`. If the actual `doc()` call is inside the wrapper's implementation, the path is found when that file is scanned — but if the wrapper builds the path dynamically, it may be missed.
- Does not perform general call-graph analysis or resolve arbitrary wrapper functions.
- Reference factory resolution is limited to simple function declarations with a single direct return statement. Arrow functions, function expressions, methods, conditional return paths, and more complex control flow are not supported.
- Does not resolve arbitrary dynamic paths or expressions that cannot be statically evaluated.
- **Dynamic collection name collisions**: Different dynamic collection names at the same path position are merged into one path. The first encountered name is retained, and a warning is emitted. Manual review is required to determine whether the collections can safely share the same rule structure. The warning fires regardless of whether one or both names are known generic identifiers (`collectionName`, `collection`, `collName`, `coll`, `name`, `type`, `kind`) — the list is used only to annotate the warning, never to suppress it.

**Schema report at the end of each run:**

After writing the suggested config, `discover` prints every schema from `.zod-mapping.json` with field count and manual-check count:

```
✅ Auto-assigned from @Collection tags:
  Posts/{postId} → PostSchema
  Posts/{postId}/Comments/{commentId} → CommentSchema

⚠ Still needs manual schema assignment:
  Reactions/{reactionId}

ℹ Available schemas from .zod-mapping.json:
  - PostSchema (7 fields) [@Collection Posts]
  - CommentSchema (3 fields (1 require manual)) [@Collection Comments]
  - ReactionSchema (2 fields) [@Collection Reactions]
  ...
```

If `.zod-mapping.json` does not exist, it prints a single warning pointing to `scan-zod`. Run `scan-zod` before `discover` if you want this list.

**Review checklist after running `discover`:**

1. Every collection your app touches must appear in the output. If one is missing, the wrapper hiding it is too complex — add it manually.
2. Replace `REPLACE_WITH_SCHEMA_NAME` with the correct schema from `.zod-mapping.json`. Collections already filled in from `@Collection` tags need no edit — verify them against the _Auto-assigned_ block, and add `@Collection` tags to the remaining schemas if you want them assigned automatically on the next `discover` run.
3. Adjust `allow` flags per collection.
4. Rename parameters (`{id}`, `{uid}`) if you prefer semantic names.
5. Copy the result into `rules.config.json` and run `validate` → `generate`.

### Marking a schema with `@AppSec` and `@Collection`

Both tags live in the JSDoc block **directly above** an `export const` initializer. `@AppSec` is required — it marks the schema for scanning. `@Collection` is optional — it lets `discover` auto-assign the schema to a collection node.

```ts
// validation/post.schema.ts

/**
 * @AppSec
 * @Collection Posts
 */
export const PostSchema = z
  .object({
    title: z.string().min(1).max(200),
    body: z.string().min(1),
    status: z.enum(["draft", "published"]),
  })
  .strict();

/**
 * @AppSec
 * @Collection Comments
 */
export const CommentSchema = z.object({
  text: z.string().min(1).max(1000),
  postId: z.string(),
});
```

- `@AppSec` alone → schema appears in `.zod-mapping.json`, `discover` writes `REPLACE_WITH_SCHEMA_NAME`.
- `@AppSec` + `@Collection Posts` → `discover` fills in `PostSchema` for every node named `Posts`, any depth.
- Value is the **collection name only** — `@Collection Posts`, not `@Collection Posts/{postId}`.
- Duplicate `@Collection` names: first match wins. Keep values unique.
- `@Collection` does not change the tree structure — only the schema attached to a node.

Resulting `.zod-mapping.json` entry:

```json
{
  "PostSchema": {
    "collection": "Posts",
    "fields": {
      "title": { "type": "string", "required": true, "min": 1, "max": 200 },
      "body": { "type": "string", "required": true, "min": 1 },
      "status": {
        "type": "string",
        "required": true,
        "enum": ["draft", "published"]
      }
    },
    "strict": true,
    "raw": "z.object({...}).strict()",
    "requiresManual": {}
  }
}
```

### `frcli validate [-c rules.config.json] [-m .zod-mapping.json]`

Checks that all schemas referenced under `schema` in `rules.config.json` are present in the mapping.

**On failure** (schema name not found):

- Prints the full collection path for each failure — e.g. `Posts/{postId}/Comments/{commentId}`
- Lists all schemas that _are_ available in the mapping
- Exits with code 1

**On success with warnings** (collection has no `schema` field):

- Prints a warning for each collection without a `schema` field
- Does **not** exit with an error — a collection without field validation is valid when validation happens in a Cloud Function
- Exits with code 0

**On success without warnings:** prints `Validation passed ✅`.

### `frcli generate [-c rules.config.json] [-m .zod-mapping.json] [-o firestore.rules]`

Reads config and mapping and writes the generated `firestore.rules` to the target directory.

Collections without a `schema` field produce `allow create` / `allow update` lines with only the owner check — no trailing `&& true`.

---

## 5. `rules.config.json` — Format

The config describes the Firestore tree and the access rules per collection. Its shape mirrors your actual Firestore hierarchy — no fixed collection names, no assumed depth, no required structure beyond what you write.

The example below is a generic illustration (posts with nested comments and reactions). Your own project's collection names, nesting depth, and field names are entirely yours — the format is the same.

```json
{
  "collections": [
    {
      "path": "Posts/{postId}",
      "ownerField": "postId",
      "schema": "PostSchema",
      "allow": { "read": true, "create": true, "update": true },
      "subcollections": [
        {
          "path": "Comments/{commentId}",
          "schema": "CommentSchema",
          "allow": { "read": true, "create": true },
          "subcollections": [
            {
              "path": "Reactions/{reactionId}",
              "allow": {
                "read": true,
                "create": true,
                "update": true,
                "delete": true
              }
            }
          ]
        }
      ]
    },
    {
      "path": "Settings/{settingId}",
      "schema": "SettingsSchema",
      "allow": { "read": true, "update": true }
    }
  ]
}
```

Note: `Reactions` has no `schema` field. That means validation for reactions is expected to happen elsewhere (e.g. a Cloud Function), and only `allow` lines are generated for it.

### Fields

| Field            | Required | Description                                                                                                                                              |
| ---------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`           | yes      | Firestore path segment with `{param}` placeholders. For subcollections, **relative** to the parent (only the last segment, e.g. `Comments/{commentId}`). |
| `ownerField`     | no       | Name of the field that holds the owner variable (e.g. `"userId"`). Used for `isOwner(userId)` checks. **Inherits to subcollections** if not set there.   |
| `schema`         | no       | Name of a schema from `.zod-mapping.json`. If omitted, no field validation is generated — only `allow` lines.                                            |
| `allow`          | no       | Per-operation flags. See below.                                                                                                                          |
| `subcollections` | no       | Array of subcollection objects, same structure as above. Any nesting depth.                                                                              |
| `customChecks`   | no       | **Not implemented.** Currently ignored. Do not use.                                                                                                      |

### `path` rules

- Top-level: the full segment, e.g. `Posts/{postId}`.
- Subcollection: **only the last segment**, e.g. `Comments/{commentId}` — not the full path.
- The `{param}` is the capture variable in the generated `match` block. It does not need to match a document field name.
- `ownerField` refers to **this same capture variable**, not to a field inside the document.

### `allow` defaults

If `allow` is omitted, the following applies:

```json
{ "read": true, "list": false, "create": true, "update": true, "delete": false }
```

If `allow` is set but individual flags are missing, the defaults apply only to the missing fields.

### Important rule

**Every collection your app touches must be listed in the config.**
Collections not listed do not appear in the generated tree and are denied by Firestore by default.

If a collection has no `@AppSec` schema (because validation happens in a Cloud Function, for example), omit the `schema` field and use only `allow`.

### Building the config from your existing code

If you don't have hand-written Firestore rules yet, `discover` can suggest a starting tree:

```powershell
npm exec -- frcli discover
```

This writes `rules.config.json.suggested`, which you then edit:

1. Replace `REPLACE_WITH_SCHEMA_NAME` per collection with the correct schema from `.zod-mapping.json`. Collections whose schema carries an `@Collection` tag are already filled in by `discover`. For the rest, add `@Collection` tags to your schemas so the next run assigns them automatically, or edit the suggested config by hand. `discover` prints the list of available schemas at the end of its run; `validate` prints it again if a placeholder remains.
2. Set `allow` flags per collection based on your access policy.
3. Rename parameters (`{id}`, `{targetDay}`) if you prefer different names.
4. Copy the result to `rules.config.json`.

Collections without an `@AppSec` schema (e.g. where validation happens in a Cloud Function) should have the `schema` field **omitted entirely** — not set to a placeholder.

---

## 6. `.zod-mapping.json` — Format

`scan-zod` creates one entry per schema found:

```json
{
  "PostSchema": {
    "collection": "Posts",
    "fields": {
      "title": {
        "type": "string",
        "required": true,
        "min": 1,
        "max": 200
      },
      "body": {
        "type": "string",
        "required": true,
        "hasComplexCheck": true,
        "complexCheckWarning": "Complex validation (refine) detected"
      }
    },
    "strict": true,
    "raw": "z.object({...}).strict()",
    "requiresManual": {
      "body": { "...": "..." }
    }
  }
}
```

### Field attributes

| Attribute             | Type     | Meaning                                                                                         |
| --------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `type`                | string   | `"string"`, `"number"`, `"boolean"`, `"timestamp"`, `"object"`, `"array"`, `"unknown"`, `"any"` |
| `required`            | boolean  | `false` for `.optional()`                                                                       |
| `nullable`            | boolean  | `true` for `.nullable()` — value may be `null`                                                  |
| `enum`                | string[] | Values from `z.enum([...])`                                                                     |
| `min` / `max`         | number   | Numeric constraints or string length                                                            |
| `regex`               | string   | Regex literal as a string (with slashes)                                                        |
| `ref`                 | string   | When referencing another schema                                                                 |
| `fields`              | object   | For nested objects                                                                              |
| `hasComplexCheck`     | boolean  | `true` for `.refine()`, `.transform()`, `z.email()`, `z.url()`, etc.                            |
| `complexCheckWarning` | string   | Description of what needs manual checking                                                       |

### Schema attributes

| Attribute        | Type    | Meaning                                                                                                           |
| ---------------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `collection`     | string  | Collection name from the `@Collection` tag. Used by `discover` for auto-assignment. Absent if the tag is not set. |
| `strict`         | boolean | `true` if `.strict()` on the top-level object                                                                     |
| `raw`            | string  | The original Zod expression (for traceability)                                                                    |
| `requiresManual` | object  | All fields with `hasComplexCheck: true`, listed flat                                                              |

---

## 7. Automatically recognized Zod patterns

| Zod                | Firestore rules translation                               |
| ------------------ | --------------------------------------------------------- |
| `z.string()`       | `is string`                                               |
| `z.number()`       | `is number`                                               |
| `z.boolean()`      | `is bool`                                                 |
| `z.date()`         | `is timestamp`                                            |
| `z.object({...})`  | `is map` + recursive field checks                         |
| `z.array(...)`     | `is list`                                                 |
| `z.enum([...])`    | `in ["a", "b", ...]`                                      |
| `.min(n)` (number) | `>= n`                                                    |
| `.max(n)` (number) | `<= n`                                                    |
| `.min(n)` (string) | `.size() >= n`                                            |
| `.max(n)` (string) | `.size() <= n`                                            |
| `.regex(/.../)`    | `.matches("...")`                                         |
| `.optional()`      | `!has(...) \|\|`                                          |
| `.nullable()`      | `== null \|\|`                                            |
| `.strict()`        | `hasComplexCheck` + hint, `hasOnly` suggestion in comment |
| `.default(...)`    | Ignored (Firestore has no defaults)                       |

Arrow-function wrappers (`() => z.object({...})`) are automatically unwrapped.

---

## 8. Zod patterns that must be checked manually (`requiresManual`)

These patterns are recognized but **not** translated. They appear as a comment block above the respective `match` block:

| Zod                                               | Reason                                             |
| ------------------------------------------------- | -------------------------------------------------- |
| `.refine()`                                       | Arbitrary JS logic, no Firestore equivalent        |
| `.superRefine()`                                  | As above, multi-step                               |
| `.transform()`                                    | Changes type/semantics, Firestore cannot transform |
| `.preprocess()`                                   | Like `transform`                                   |
| `z.email()` / `z.url()` / `z.uuid()` / `z.cuid()` | No built-in regex — user decides                   |
| `z.record()` / `z.map()`                          | Dynamic keys, not mappable                         |
| Reference to another schema (`ref`)               | CLI does not expand, user checks the relationship  |
| Array-of-objects                                  | Element checks are business logic                  |
| `.strict()`                                       | `hasOnly` whitelist is policy, not automatic       |

---

## 9. Generated Firestore rules — structure

```rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null;
    }

    function isOwner(userId) {
      return request.auth != null && request.auth.uid == userId;
    }

    match /security/{document=**} {
      allow read, write: if false;
    }

    match /Posts/{postId} {
      // ------------------------------------------------------------
      // WARNING: REQUIRES MANUAL - schema: PostSchema
      // ------------------------------------------------------------
      // .strict() detected - define the field whitelist yourself.
      // Candidates: title, body
      // (add server-managed fields like uid, createdAt if present)
      //
      // - body: Complex validation (refine) detected
      //
      // Suggested create rule (uncomment and adapt):
      // // allow create: if isOwner(postId)
      // //   && request.resource.data.keys().hasOnly([...]);
      // ------------------------------------------------------------
      function hasRequired_PostSchema() {
        return (...);
      }
      allow read:   if isOwner(postId);
      allow list:   if false;
      allow create: if isOwner(postId) && hasRequired_PostSchema();
      allow update: if isOwner(postId) && hasRequired_PostSchema();
      allow delete: if false;

      match /Comments/{commentId} { ... }
    }
  }
}
```

The `REQUIRES MANUAL` blocks are the most important part. They show the user where follow-up work is needed and, for `.strict()`, suggest a concrete `hasOnly` expression that the user can uncomment and adapt.

For collections **without** a `schema` field, `allow create` and `allow update` contain only the owner check — no trailing `&& true`.

---

## 10. Workflow

### Option A — you already have a hand-written `rules.config.json`

```powershell
# 1. Collect all @AppSec schemas
npm exec -- frcli scan-zod

# 2. Validate config against mapping
npm exec -- frcli validate

# 3. Generate rules
npm exec -- frcli generate
```

### Option B — start from your existing code

```powershell
# 1. Create a config template only if rules.config.json does not exist
npm exec -- frcli init

# 2. Collect all @AppSec schemas
npm exec -- frcli scan-zod

# 3. Discover your collection tree from doc()/collection() calls
npm exec -- frcli discover

# 4. Review rules.config.json.suggested:
#    - assign or verify schemas per collection (discover lists them at the end)
#    - adjust allow flags
#    - manually transfer the reviewed configuration into rules.config.json

# 5. Validate
npm exec -- frcli validate

# 6. Generate rules
npm exec -- frcli generate
```

### Review and roll out

```powershell
# 1. Diff against your current rules file
Compare-Object (Get-Content firebase-rules/firestore.rules) (Get-Content firestore.rules)

# 2. Go through all REQUIRES MANUAL blocks and adjust as needed

# 3. Check syntax against Firebase (no live deploy)
npm exec -- firebase deploy --only firestore:rules --dry-run

# 4. Emulator test against real writes
npm exec -- firebase emulators:start --only firestore

# 5. Only then go live
npm exec -- firebase deploy --only firestore:rules
```

### The `--` in `npm exec --`

`firebase-tools` must be installed locally (Section 3) for `npm exec --` to find it. Always use `--`:

- **Correct:** `npm exec -- firebase deploy --only firestore:rules --dry-run`
- **Wrong:** `npm exec firebase deploy --only firestore:rules --dry-run` — npm interprets `--only firestore:rules` as its own config, deploys **all** targets (Functions, Storage, Firestore), and skips `--dry-run`. This has happened.

---

## 11. Important notes before deploying

### The generated rules are stricter than hand-written ones

If your previous rules were only access control (e.g. `allow read: if isOwner(userId)`), the CLI adds **field validation**. A client that previously got through can be rejected because a field does not match the Zod type. This is intentional, but it is a difference you need to be aware of.

### Consider the Cloud Function model

If writes do not happen directly from the client but via Cloud Functions (the Admin SDK bypasses the rules entirely), the generated field checks are redundant. In that case:

- Use rules as a pure access-control layer
- Omit `schema` per collection in the config
- Leave the actual validation in the Cloud Function

The CLI currently has **no** option to disable field validation per collection while still listing the schema. Workaround: do not set `schema` and keep the Zod information only as documentation.

### Server fields with `.strict()`

If a schema uses `.strict()` but the document contains additional fields (e.g. `uid`, `createdAt`, `updatedAt`), the user must add these to the `hasOnly` expression when activating the suggestion. The comment block points this out.

### The `security` block is not a global deny-all

The generated file contains:

```rules
match /security/{document=**} {
  allow read, write: if false;
}
```

This block protects **only** documents under the path `/security/...` in your database. It is not a global safeguard. All other collections need their own `allow` rules — which the generator covers through `rules.config.json`.

### Collections must be complete

If a collection or subcollection is missing from the config, it is also missing from the rules. Firestore will then deny all access to it. Before deploying, check the config line by line against the real backend structure.

---

## 12. Troubleshooting

### `Cannot find module 'figures'` or `ERR_REQUIRE_ESM`

The CLI uses CommonJS. `figures` must be installed in version 3.x, `chalk` in version 4.x:

```powershell
npm install chalk@4 figures@3.2.0
```

### `Cannot find module '.../firestore-rules-cli/dist/cli.js'` after installing from GitHub

npm clones git dependencies into `node_modules` and runs the `prepare` script. If `prepare` is missing or fails, `dist/` is never built. Fixes:

- In the CLI repo, add to `package.json`:
  ```json
  "scripts": { "prepare": "npm run build" }
  ```
- Reinstall in the target project: `npm install --save-dev github:John-CFO/firestore-rules-cli`
- Or fall back to _Local development_ in Section 3 (clone + `npm run build` + `npm link`).

### `npm exec could not determine executable to run` (when calling `firebase`)

`firebase-tools` is not installed locally. `npm exec --` searches only in the project's `node_modules/.bin`, not the global PATH.

Fix: `npm install --save-dev firebase-tools` in the target project, then `npm exec -- firebase ...`.

### `Schema referenced in config does not exist in mapping`

`validate` found a `schema` value in `rules.config.json` that does not exist in `.zod-mapping.json`. The error output looks like this:

```
Schema referenced in config does not exist in mapping: "REPLACE_WITH_SCHEMA_NAME" (at Posts/{postId}/Comments/{commentId})

Available schemas in .zod-mapping.json:
  - PostSchema
  - CommentSchema
  - ...

Fix: edit rules.config.json and replace the "schema" value, or
     remove the "schema" field if this collection has no @AppSec schema.
```

**Common causes:**

- You ran `discover` and left `REPLACE_WITH_SCHEMA_NAME` in place. Replace it with one of the listed schemas, or remove the `schema` field entirely.
- `scan-zod` did not find the schema. Causes: `@AppSec` tag not directly above `export const`; typo in the schema name; file outside the `--pattern` range; no `src/` folder and scan ran without `--pattern`.

### `Warning: collection ... has no schema`

Not an error. `validate` exits successfully but warns that the collection gets only `allow` rules without field validation. Expected when validation runs in a Cloud Function. Add a `schema` name from `.zod-mapping.json` if you want field validation.

### `Found 0 Zod schemas`

Usually a pattern problem. Causes:

- The `@AppSec` schemas live in a folder not covered by the pattern. Specify explicitly, for example `--pattern "validation/**/*.{ts,tsx}"` or, for `.ts` files only, `--pattern "validation/**/*.ts"`.
- `tsconfig.json` excludes the folder.
- The file extension is not covered by the pattern. The default is `**/*.{ts,tsx}`; if you narrowed the pattern to `**/*.ts`, `.tsx` files are skipped.

### `discover` finds fewer collections than expected

`discover` statically analyzes `doc()` and `collection()` calls. It supports string-literal arguments, simple variable references, inline document references such as `doc(collection(...))`, and basic reference factory functions.

Some constructs cannot be resolved automatically:

- **Reference factories**: Only simple function declarations with exactly one direct `return` statement are supported. Arrow functions, function expressions, methods, multiple return statements, and conditional control flow are not resolved.
- **Template literals**: Dynamic template expressions such as ``doc(db, `Users/${uid}/Posts`)`` cannot be resolved. `discover` emits a warning and skips the path. Use the multi-argument form instead: `doc(db, "Users", uid, "Posts")`.
- **Dynamic expressions**: Expressions such as `doc(db, getPath())` or paths constructed through binary expressions cannot be resolved at scan time.
- **Method calls**: Calls such as `db.doc()` and `db.collection()` are ignored. The scanner recognizes identifier-based `doc()` and `collection()` calls, not method calls.

Check the warning list printed after `discover` for unresolved or skipped paths.

### `discover` scans way too many files

If `Files scanned` shows tens of thousands, something outside your source tree is being pulled in. `discover` excludes any path containing `/node_modules/` — top-level and nested. If you still see a huge count:

- The project might have a large `dist/` or generated folder that `tsconfig.json` includes. Check its `exclude` list.
- The pattern might be too broad. Narrow it: `--pattern "src/**/*.ts"` or `--pattern "validation/**/*.ts"`.

### `discover` output contains `REPLACE_WITH_SCHEMA_NAME`

Expected for collections whose schema does not carry an `@Collection` tag. Add `@Collection <CollectionName>` to the corresponding schema (see §4 _Marking a schema with `@AppSec` and `@Collection`_) and re-run `discover`, or edit `rules.config.json.suggested` manually. `discover` lists available schemas (with their `@Collection` targets) at the end of its run; `validate` lists them again on failure.

### `Dry run complete!` with many "Invalid function name: has" warnings

These warnings are false positives from the Firebase CLI linter. The `has()` method is a built-in on `keys()` expressions, but the linter doesn't know it. The same applies to `Invalid variable name: request` — `request` is the entry point to Firestore rules context.

The decisive line is `cloud.firestore: rules file ... compiled successfully`. If it is there, the file is valid.

### `Unused function: isSignedIn`

Appears when every collection uses `ownerField`. Cosmetic. `isSignedIn` is kept as a fallback for collections without `ownerField`. Safe to ignore.

### Generated rules differ from hand-written ones

Expected. The generated rules include field validation. If you only want access control, omit `schema` per collection.

### `no such file or directory, open '.zod-mapping.json'`

`generate` is running without a prior `scan-zod`. Scan first, then generate.

### Emulator tests fail on `create` or `update` after generating rules

Expected. The CLI is conservative: it sets `allow create: if false;` and `allow update: if false;` by default for collections where it cannot guarantee the safety of the operation, and it omits the `hasOnly()` field whitelist.

To fix this, open the generated `firestore.rules` and look for the `WARNING: REQUIRES MANUAL` blocks. You must consciously activate the `allow` rules and define the exact fields the client is allowed to write (e.g., by uncommenting the suggested `hasOnly([...])` expression and adding any server-managed fields).

If an emulator test fails because an "unexpected field" succeeded, add a `keys().hasOnly([...])` check to the respective validation function.

---

## 13. Feedback & Bug Reports

If you are using `frcli` in a real-world project, I would love to hear about it! Your feedback helps shape the future development of this CLI.

Please [open an issue](https://github.com/John-CFO/firestore-rules-cli/issues/new) and share:

- **Project type** (e.g., React Native, Web App, Backend, Cloud Functions)
- **Firebase version**
- **What worked well** (which structures did it discover perfectly?)
- **What didn't work** (which dynamic paths or factories did it miss?)

---

## 14. Testing

Two layers of testing exist. The first is portable and runs in CI; the second is optional and runs against external reference projects.

### Contributor checks

Run these checks before submitting changes:

```powershell
npm ci
npm run build
npm run lint
npm test
npm audit --audit-level=moderate
```

- `npm ci`: Install dependencies from the lockfile.
- `npm run build`: Check TypeScript compilation.
- `npm run lint`: Run ESLint.
- `npm test`: Execute the test suite.
- `npm audit --audit-level=moderate`: Check dependencies for known vulnerabilities of moderate or higher severity.

### CI checks

The CI pipeline runs `npm run build` for TypeScript compilation, `npm run lint` for ESLint, `npm test` for the automated tests, and `npm audit --audit-level=moderate` for the dependency vulnerability audit. The dependency audit checks dependencies for known vulnerabilities of moderate or higher severity; it does not guarantee complete application security.

### Known security advisories

The current dependency audit reports a moderate-severity advisory
affecting the transitive `glob` dependency in the ESLint toolchain.

This vulnerability has been assessed and temporarily accepted based on
the currently observed project configuration.

See [DEPENDABOT_SECURITY.md](DEPENDABOT_SECURITY.md) for the full
assessment, mitigation measures and reassessment criteria.

### Automated tests

```powershell
npm test
```

Runs the unit and integration suites via Vitest:

- `tests/unit/structureDiscovery.test.ts` — `buildTree` in isolation: path merging, malformed path handling, parameter-name preference.
- `tests/integration/structureDiscovery.test.ts` — `discoverStructure` end-to-end against fixtures in `tests/fixtures/`: modular SDK calls, reference resolution, dynamic segments, unsupported expressions.

These tests ship with the repository, require no external projects, and are the primary regression suite. Any change to the discovery code must keep them green.

### Reference Project Compatibility Testing

The CLI is additionally validated against three external projects that exercise realistic Firestore structures:

- **ChronoCraft** — https://github.com/John-CFO/ChronoCraft
- **VitalTrack** — https://github.com/Paige668/VitalTrack
- **DueIt** — https://github.com/Pedrom2002/dueit

This validation is **manual and optional**. It is not part of `npm test`, not part of any CI workflow, and the reference projects are not vendored into this repository.

#### Prerequisites

- Node.js >=22.12.0 and npm
- A local clone of this repository, built (`npm run build`)
- A local clone of each reference project at the commit listed below
- PowerShell (commands below are Windows-specific; adapt for other shells)

#### Prepare the CLI

```powershell
cd C:\Path\to\firestore-rules-cli
npm install
npm run build
```

The build produces `dist/cli.js`, which the commands below invoke directly. No global install or `npm link` is required.

#### Clone the reference projects

```powershell
cd C:\Path\to
git clone https://github.com/John-CFO/ChronoCraft chronocraft
git clone https://github.com/Paige668/VitalTrack vitaltrack
git clone https://github.com/Pedrom2002/dueit dueit
```

Pin each clone to the validated commit before running (see _Tested commits_ below).

#### Run discovery against each project

```powershell
cd C:\Path\to\chronocraft
node C:\Path\to\firestore-rules-cli\dist\cli.js discover

cd C:\Path\to\vitaltrack
node C:\Path\to\firestore-rules-cli\dist\cli.js discover

cd C:\Path\to\dueit
node C:\Path\to\firestore-rules-cli\dist\cli.js discover
```

Each run writes `rules.config.json.suggested` into the project's working directory. Compare the resulting collection tree and warning list against the expected results below.

If you have run `npm link` in the CLI repo and `npm link firestore-rules-cli` in each project (Section 3, _Local development_), you can use `npm exec -- frcli discover` instead of the `node ...` form.

#### Expected results

Numbers below are from the validated runs. A contributor should compare their `rules.config.json.suggested` paths and the warning list against these values. Exact warning line numbers are not part of the expectation — only the warning types and their counts.

**ChronoCraft** (209 files scanned, 47 `doc()` calls, 9 `collection()` calls, 7 distinct paths, 6 retained):

- Auto-assigned from `@Collection` tags:
  - `Users/{currentUid}` → `FirestoreUserUpdateSchema`
  - `Users/{currentUid}/Services/{serviceId}/Projects/{projectId}` → `ProjectStateSchema`
  - `Users/{currentUid}/Services/{serviceId}/Vacations/{vacationId}` → `VacationInputSchema`
- Awaiting manual schema assignment:
  - `Users/{currentUid}/Services/{serviceId}`
  - `Users/{currentUid}/Services/{serviceId}/Projects/{projectId}/Notes/{id}`
  - `Users/{currentUid}/Services/{serviceId}/WorkHours/{targetDay}`
- Rejected: one dynamic collection name (`{path}/{docId}`)
- Warnings: 14 total — 2 template expressions, 1 binary expression, 10 path-style strings, 1 dynamic collection name

**VitalTrack** (27 files scanned, 21 `doc()` calls, 8 `collection()` calls, 3 distinct paths, 2 retained):

- Auto-assigned from `@Collection` tags:
  - `users/{uid}` → `heightSchema`
  - `users/{uid}/weight_logs/{logId}` → `weightLogSchema`
- Rejected: one dynamic collection name (`{path}/{docId}`)
- Warnings: 22 total — 21 path-style strings, 1 dynamic collection name

**DueIt** (337 files scanned, 59 `doc()` calls, 18 `collection()` calls, 20 distinct paths):

- Auto-assigned from `@Collection` tags:
  - `couples/{coupleId}/categories/{categoryId}` → `categorySchema`
  - `couples/{coupleId}/categories/{categoryId}/subcategories/{subcategoryId}` → `subcategorySchema`
  - `couples/{coupleId}/tasks/{taskId}/comments/{docId}` → `commentSchema`
  - `couples/{coupleId}/events/{eventId}` → `eventSchema`
  - `couples/{coupleId}/inventoryItems/{itemId}` → `inventoryItemSchema`
  - `couples/{coupleId}/notes/{noteId}` → `noteSchema`
  - `couples/{coupleId}/retrospectives/{monthKey}` → `retrospectiveSchema`
  - `couples/{coupleId}/shoppingItems/{itemId}` → `shoppingItemSchema`
- Awaiting manual schema assignment:
  - `users/{userId}`
  - `couples/{coupleId}`
  - `couples/{coupleId}/badges/{userId}`
  - `couples/{coupleId}/tasks/{taskId}`
  - `couples/{coupleId}/streaks/{userId}`
  - `couples/{coupleId}/meta/xp`
  - `inviteCodes/{inviteCode}`
  - `rateLimits/{userId}`
  - `rateLimits/{userId}/buckets/inviteCode`
  - `rateLimits/{userId}/buckets/nudge`
  - `nudges/{docId}`
  - `fcmTokens/{userId}`
- Dynamic collection path (access disabled): `couples/{coupleId}/{sub}/{docId}`
- Static document paths flagged for review: `couples/{coupleId}/meta/xp`, `rateLimits/{userId}/buckets/inviteCode`, `rateLimits/{userId}/buckets/nudge`
- Warnings: 12 total — 11 path-style strings, 1 dynamic collection name

If a run produces different paths or a significantly different number of warnings, do not adjust the expectation silently. Either the CLI regressed, or the reference project evolved — investigate before continuing.

#### Tested commits

| Project     | Commit SHA                               | Date       |
| ----------- | ---------------------------------------- | ---------- |
| ChronoCraft | 442b92fd1f1a543bfdf7676c2c643658282d783e | 2026-12-04 |
| VitalTrack  | 605ffc012188e5bc0dc995181e082d0b3913a36  | 2026-12-04 |
| DueIt       | b19e358a6090709bf68056ff564df4a47d881d32 | 2026-12-04 |

#### Note on evolving reference projects

The reference projects are maintained independently and may change or be removed. Newer commits can produce different discovery results. The commit SHAs above pin a known-good state. Deviations against newer states are not automatically CLI regressions.

No guarantee is made that the reference projects remain available indefinitely.

## 15. .gitignore

The following artifacts are generated and do not belong in the target project's repository:

```gitignore
.zod-mapping.json
firestore.rules
rules.config.json.suggested
```

`rules.config.json.suggested` is a temporary working file produced by `discover`. Once you've copied your edits into `rules.config.json`, delete the `.suggested` file or leave it gitignored.

`rules.config.json` is hand-written and **should** be committed to the repository — otherwise every team member has to rebuild it.

---

## 16. Project tree

```
firestore-rules-cli/
├─ src/
│  ├─ cli.ts                     # CLI entrypoint (CommonJS, shebang)
│  ├─ commands/
│  │  ├─ discover.ts             # Suggests rules.config.json from source scan
│  │  ├─ init.ts
│  │  ├─ scanZod.ts
│  │  ├─ validate.ts
│  │  └─ generate.ts
│  ├─ core/
│  │  ├─ structureDiscovery.ts   # doc()/collection() scan + tree builder
│  │  ├─ zodParser.ts            # ts-morph-based Zod parser
│  │  ├─ ruleCompiler.ts         # Zod field → Firestore expression
│  │  └─ fileUtils.ts            # JSON I/O
│  └─ types/
│     ├─ Config.ts
│     ├─ Mapping.ts
│     └─ GeneratorOpts.d.ts
├─ dist/                         # Build output (tsc)
│  └─ cli.js                     # bin target
├─ package.json
└─ README.md
```

---

## 17. License

MIT.
