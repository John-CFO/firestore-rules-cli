import { describe, expect, it } from "vitest";
import { buildTree } from "../../src/core/structureDiscovery";

describe("buildTree", () => {
  it("prefers descriptive parameter names over uid", () => {
    const result = buildTree(
      [
        ["users", "{uid}"],
        ["users", "{userId}"],
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("users/{userId}");
  });

  it("keeps different static document IDs separate", () => {
    const result = buildTree(
      [
        ["users", "user-1"],
        ["users", "user-2"],
      ],
      [],
    );

    expect(result).toHaveLength(2);
    expect(result.map((node) => node.path)).toEqual([
      "users/user-1",
      "users/user-2",
    ]);
  });

  it("merges different dynamic document parameter names", () => {
    const result = buildTree(
      [
        ["users", "{userId}"],
        ["users", "{uid}"],
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("users/{userId}");
  });

  it("prefers descriptive parameter names over generic names", () => {
    const result = buildTree(
      [
        ["users", "{docId}"],
        ["users", "{userId}"],
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("users/{userId}");
  });

  it("keeps descriptive parameter names when encountered first", () => {
    const result = buildTree(
      [
        ["users", "{userId}"],
        ["users", "{docId}"],
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("users/{userId}");
  });

  it("builds nested subcollections", () => {
    const result = buildTree(
      [["users", "{userId}", "projects", "{projectId}"]],
      [],
    );

    expect(result).toEqual([
      {
        path: "users/{userId}",
        children: [
          {
            path: "projects/{projectId}",
            children: [],
          },
        ],
      },
    ]);
  });

  it("merges nested paths with different document parameter names", () => {
    const result = buildTree(
      [
        ["users", "{uid}", "projects", "{docId}"],
        ["users", "{userId}", "projects", "{projectId}"],
      ],
      [],
    );

    expect(result).toEqual([
      {
        path: "users/{userId}",
        children: [
          {
            path: "projects/{projectId}",
            children: [],
          },
        ],
      },
    ]);
  });

  it("ignores dynamic root collection names and reports a warning", () => {
    const warnings: string[] = [];

    const result = buildTree([["{collectionName}", "{docId}"]], warnings);

    expect(result).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("Dynamic collection name ignored");
  });

  it("does not create duplicate paths", () => {
    const result = buildTree(
      [
        ["users", "{userId}"],
        ["users", "{userId}"],
        ["users", "{userId}", "projects", "{projectId}"],
        ["users", "{userId}", "projects", "{projectId}"],
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0].children).toHaveLength(1);
  });

  it("supports dynamic nested collection names", () => {
    const result = buildTree(
      [["users", "{userId}", "{collectionName}", "{docId}"]],
      [],
    );

    expect(result).toEqual([
      {
        path: "users/{userId}",
        children: [
          {
            path: "{collectionName}/{docId}",
            children: [],
          },
        ],
      },
    ]);
  });

  it("preserves static document IDs in nested collections", () => {
    const result = buildTree(
      [
        ["users", "{userId}", "settings", "profile"],
        ["users", "{userId}", "settings", "preferences"],
      ],
      [],
    );

    expect(result[0].children).toHaveLength(2);
    expect(result[0].children.map((node) => node.path)).toEqual([
      "settings/profile",
      "settings/preferences",
    ]);
  });

  it("ignores malformed paths with odd segment count", () => {
    const warnings: string[] = [];

    const result = buildTree([["users", "{userId}", "projects"]], warnings);

    expect(result).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("Malformed path ignored");
  });

  it("ignores empty paths without crashing", () => {
    const warnings: string[] = [];

    const result = buildTree([[]], warnings);

    expect(result).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("Malformed path ignored");
  });

  it("attaches subcollection to an existing parent", () => {
    const result = buildTree(
      [
        ["users", "{userId}"],
        ["users", "{userId}", "projects", "{projectId}"],
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("users/{userId}");
    expect(result[0].children).toEqual([
      { path: "projects/{projectId}", children: [] },
    ]);
  });

  it("attaches subcollection when child path is seen first", () => {
    const result = buildTree(
      [
        ["users", "{userId}", "projects", "{projectId}"],
        ["users", "{userId}"],
      ],
      [],
    );

    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("users/{userId}");
    expect(result[0].children).toEqual([
      { path: "projects/{projectId}", children: [] },
    ]);
  });
});
