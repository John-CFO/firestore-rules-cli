import { describe, expect, it } from "vitest";
import { discoverStructure } from "../../src/core/structureDiscovery";

describe("discoverStructure", () => {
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
        path: "couples/couple-123",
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
});
