import { describe, expect, it } from "vitest";
import { discoverStructure } from "../../src/core/structureDiscovery";

describe("discoverStructure", () => {
  it("prefers descriptive parameter names over uid in merged paths", () => {
    const result = discoverStructure(
      "tests/fixtures/dynamic-collection-segments.ts",
    );

    expect(result.filesScanned).toBe(1);
    expect(result.docCallsFound).toBe(2);
    expect(result.collectionCallsFound).toBe(0);
    expect(result.uniquePaths).toBe(1);

    expect(result.collections).toEqual([
      {
        path: "accounts/{userId}",
        children: [],
      },
    ]);

    expect(result.warnings).toHaveLength(0);
  });

  it("discovers Firestore paths from TypeScript fixtures", () => {
    const result = discoverStructure("tests/fixtures/firestore-paths.ts");

    expect(result.filesScanned).toBe(1);
    expect(result.docCallsFound).toBe(3);
    expect(result.collectionCallsFound).toBe(2);

    expect(result.collections).toEqual([
      {
        path: "users/{userId}",
        children: [
          {
            path: "projects/{projectId}",
            children: [],
          },
        ],
      },
      {
        path: "users/user-123",
        children: [],
      },
    ]);
  });

  it("discovers dynamic collections and reports unsupported paths", () => {
    const result = discoverStructure("tests/fixtures/dynamic-collections.ts");

    expect(result.filesScanned).toBe(1);
    expect(result.docCallsFound).toBe(5);
    expect(result.collectionCallsFound).toBe(1);

    expect(result.collections).toEqual([
      {
        path: "users/{userId}",
        children: [
          {
            path: "{collectionName}/{docId}",
            children: [],
          },
        ],
      },
      {
        path: "users/fixed-user",
        children: [],
      },
    ]);

    expect(result.warnings).toHaveLength(2);

    expect(
      result.warnings.some((warning) =>
        warning.includes("cannot resolve argument"),
      ),
    ).toBe(true);

    expect(
      result.warnings.some((warning) => warning.includes("path-style string")),
    ).toBe(true);
  });

  it("resolves document references from variables and inline collections", () => {
    const result = discoverStructure("tests/fixtures/document-references.ts");

    expect(result.filesScanned).toBe(1);
    expect(result.docCallsFound).toBe(3);
    expect(result.collectionCallsFound).toBe(2);

    expect(result.collections).toEqual([
      {
        path: "couples/{coupleId}",
        children: [
          {
            path: "categories/{docId}",
            children: [],
          },
        ],
      },
      {
        path: "users/{docId}",
        children: [],
      },
    ]);

    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("cannot resolve document reference");
  });

  it("ignores Firebase Admin SDK method calls", () => {
    const result = discoverStructure("tests/fixtures/admin-sdk.ts");

    expect(result.filesScanned).toBe(1);
    expect(result.docCallsFound).toBe(0);
    expect(result.collectionCallsFound).toBe(0);

    expect(result.collections).toEqual([]);
    expect(result.warnings).toHaveLength(0);
  });

  it("distinguishes Admin SDK method calls from modular SDK function calls", () => {
    const result = discoverStructure("tests/fixtures/sdk-call-types.ts");

    expect(result.filesScanned).toBe(1);

    // Only modular SDK function calls are counted
    expect(result.docCallsFound).toBe(1);
    expect(result.collectionCallsFound).toBe(1);

    expect(result.uniquePaths).toBe(2);

    expect(result.collections).toEqual([
      {
        path: "clientUsers/client-user",
        children: [],
      },
      {
        path: "clientProjects/{docId}",
        children: [],
      },
    ]);

    expect(result.warnings).toHaveLength(0);
  });

  it("warns on dynamic collection name collisions regardless of generic status", () => {
    const result = discoverStructure(
      "tests/fixtures/dynamic-collection-collision.ts",
    );

    const collisions = result.warnings.filter((w) =>
      w.includes("Dynamic collection name collision"),
    );

    // Case 1 (users), Case 2 (projects), Case 3 (teams)
    expect(collisions).toHaveLength(3);

    expect(
      collisions.some((w) => w.includes("{collA}") && w.includes("{collB}")),
    ).toBe(true);
    expect(
      collisions.some(
        (w) => w.includes("{collectionName}") && w.includes("{collA}"),
      ),
    ).toBe(true);
    expect(
      collisions.some(
        (w) => w.includes("{collectionName}") && w.includes("{name}"),
      ),
    ).toBe(true);
  });

  it("does not warn on identical placeholders or on document-param differences", () => {
    const result = discoverStructure(
      "tests/fixtures/dynamic-collection-collision.ts",
    );

    const collisions = result.warnings.filter((w) =>
      w.includes("Dynamic collection name collision"),
    );

    expect(collisions.some((w) => w.includes("orders"))).toBe(false);
    expect(collisions.some((w) => w.includes("reports"))).toBe(false);
  });

  it("warns and skips paths with unsupported expression arguments", () => {
    const result = discoverStructure(
      "tests/fixtures/unsupported-expressions.ts",
    );

    expect(result.filesScanned).toBe(1);
    expect(result.docCallsFound).toBe(3);
    expect(result.collectionCallsFound).toBe(0);

    // Every call was skipped: no partial paths, no merged nodes
    expect(result.collections).toEqual([]);
    expect(result.uniquePaths).toBe(0);

    expect(result.warnings).toHaveLength(3);
    for (const warning of result.warnings) {
      expect(warning).toContain("cannot resolve argument");
    }
  });

  it("resolves chained factory substitutions to the outermost variable name", () => {
    const result = discoverStructure(
      "tests/fixtures/nested-reference-factories.ts",
    );

    expect(result.filesScanned).toBe(1);

    expect(result.collections).toEqual([
      {
        path: "users/{realUserId}",
        children: [],
      },
    ]);
  });

  it("deduplicates identical paths across files", () => {
    const result = discoverStructure("tests/fixtures/multi-file/same/*.ts");

    expect(result.filesScanned).toBe(2);
    expect(result.docCallsFound).toBe(2);
    expect(result.collectionCallsFound).toBe(0);
    expect(result.uniquePaths).toBe(1);

    expect(result.collections).toEqual([
      { path: "users/{userId}", children: [] },
    ]);
    expect(result.warnings).toHaveLength(0);
  });

  it("keeps static and dynamic document IDs as distinct nodes across files", () => {
    const result = discoverStructure("tests/fixtures/multi-file/distinct/*.ts");

    expect(result.filesScanned).toBe(2);
    expect(result.docCallsFound).toBe(2);
    expect(result.uniquePaths).toBe(2);

    const paths = result.collections.map((c) => c.path).sort();
    expect(paths).toEqual(["users/user-123", "users/{userId}"]);
    expect(result.warnings).toHaveLength(0);
  });

  it("merges three parameter variants into one descriptive node", () => {
    const result = discoverStructure("tests/fixtures/multi-param-variants.ts");

    expect(result.docCallsFound).toBe(3);
    expect(result.uniquePaths).toBe(1);

    expect(result.collections).toEqual([
      { path: "users/{userId}", children: [] },
    ]);
    expect(result.warnings).toHaveLength(0);
  });
});
