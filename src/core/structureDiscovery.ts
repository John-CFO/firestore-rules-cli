// src/core/structureDiscovery.ts

import { Node } from "ts-morph";

import type { CallExpression, Expression, SourceFile } from "ts-morph";

const { Project, SyntaxKind } = require("ts-morph");

export interface DiscoveredCollection {
  path: string; // e.g. "Users/{uid}"
  children: DiscoveredCollection[];
}

export interface DiscoveryResult {
  collections: DiscoveredCollection[];
  filesScanned: number;
  docCallsFound: number;
  collectionCallsFound: number;
  uniquePaths: number;
  warnings: string[];
}

// Collection param names that are known to be generic. Used only to annotate
// collision warnings - does NOT suppress warnings for different names.
const GENERIC_COLLECTION_PARAMS = new Set([
  "collectionName",
  "collection",
  "collName",
  "coll",
  "name",
  "type",
  "kind",
]);

// Param names that carry no information about the domain
const PLACEHOLDER_PARAMS = new Set(["docId", "id", "param", "uid"]);

const DYNAMIC_SEGMENT_RE = /^\{[A-Za-z_][A-Za-z0-9_]*\}$/;

function isDynamicSegment(segment: string): boolean {
  return DYNAMIC_SEGMENT_RE.test(segment);
}

function segmentKey(segment: string): string {
  return isDynamicSegment(segment) ? "{}" : segment;
}

function pathKey(path: string[]): string {
  return path.map(segmentKey).join("/");
}

// Unwrap `x as T`, `<T>x`, `x!`, `(x)`, `x satisfies T`
function unwrapArg(node: Expression): Expression {
  let current = node;

  while (
    Node.isAsExpression(current) ||
    Node.isTypeAssertion(current) ||
    Node.isNonNullExpression(current) ||
    Node.isParenthesizedExpression(current) ||
    Node.isSatisfiesExpression(current)
  ) {
    current = current.getExpression();
  }

  return current;
}

function resolveReference(
  node: Expression,
  substitutions = new Map<string, Expression>(),
  depth = 0,
): { expression: Expression; substitutions: Map<string, Expression> } {
  const expression = unwrapArg(node);

  if (depth > 10) {
    return { expression, substitutions };
  }

  // Resolve variable references
  if (expression.getKind() === SyntaxKind.Identifier) {
    const declaration = expression.getSymbol()?.getValueDeclaration();

    if (
      declaration &&
      "getInitializer" in declaration &&
      typeof declaration.getInitializer === "function"
    ) {
      const initializer = declaration.getInitializer();

      if (initializer) {
        return resolveReference(initializer, substitutions, depth + 1);
      }
    }

    return { expression, substitutions };
  }

  // Resolve function calls through their return statement
  if (Node.isCallExpression(expression)) {
    const callee = expression.getExpression();
    const declaration = callee.getSymbol()?.getValueDeclaration();

    if (!Node.isFunctionDeclaration(declaration)) {
      return { expression, substitutions };
    }

    const body = declaration.getBody();
    if (!body || !Node.isBlock(body)) {
      return { expression, substitutions };
    }

    const returnStatements = body
      .getStatements()
      .filter(Node.isReturnStatement);

    if (returnStatements.length !== 1) {
      return { expression, substitutions };
    }

    const returnExpression = returnStatements[0].getExpression();
    if (!returnExpression) {
      return { expression, substitutions };
    }

    const parameters = declaration.getParameters();
    const argumentsList = expression.getArguments() as Expression[];
    const resolvedSubstitutions = new Map(substitutions);

    parameters.forEach((parameter, index) => {
      const argument = argumentsList[index];

      if (argument) {
        resolvedSubstitutions.set(parameter.getName(), argument);
      }
    });

    return resolveReference(returnExpression, resolvedSubstitutions, depth + 1);
  }

  return { expression, substitutions };
}

const MAX_SUBSTITUTION_DEPTH = 10;

/**
 * Resolve an identifier through the substitution map, following chained
 * factory parameters up to MAX_SUBSTITUTION_DEPTH levels. A visited-set
 * guards against cycles (a factory parameter named the same as the variable
 * it is bound to at the call site).
 */
function resolveArgumentSubstitution(
  arg: Expression,
  substitutions: Map<string, Expression>,
): Expression {
  let current = unwrapArg(arg);
  const visited = new Set<string>();
  let depth = 0;

  while (depth < MAX_SUBSTITUTION_DEPTH) {
    if (current.getKind() !== SyntaxKind.Identifier) break;
    const name = current.getText();
    if (visited.has(name)) break;
    if (!substitutions.has(name)) break;
    visited.add(name);

    const replacement = substitutions.get(name);
    if (!replacement) break;
    current = unwrapArg(replacement);
    depth++;
  }

  return current;
}

function extractSegments(
  args: Expression[],
  sf: SourceFile,
  call: CallExpression,
  warnings: string[],
  substitutions = new Map<string, Expression>(),
): string[] | null {
  const segments: string[] = [];

  // doc(ref) or doc(collection(...))
  if (args.length === 1) {
    const resolved = resolveReference(args[0]);
    const reference = resolved.expression;

    if (
      !Node.isCallExpression(reference) ||
      !["collection", "doc"].includes(
        reference.getExpression().getText().split(".").pop() || "",
      )
    ) {
      warnings.push(
        `${sf.getFilePath()}:${call.getStartLineNumber()} - ` +
          `cannot resolve document reference "${args[0].getText()}"`,
      );
      return null;
    }

    return extractSegments(
      reference.getArguments() as Expression[],
      sf,
      call,
      warnings,
      resolved.substitutions,
    );
  }

  for (let i = 1; i < args.length; i++) {
    const arg = resolveArgumentSubstitution(args[i], substitutions);
    const kind = arg.getKind();
    if (
      Node.isStringLiteral(arg) ||
      Node.isNoSubstitutionTemplateLiteral(arg)
    ) {
      const literal = arg.getLiteralText();

      if (literal.includes("/")) {
        warnings.push(
          `${sf.getFilePath()}:${call.getStartLineNumber()} - ` +
            `path-style string "${literal}" not supported, use multi-arg form`,
        );
        return null;
      }

      segments.push(literal);
      continue;
    }

    if (
      kind === SyntaxKind.Identifier ||
      kind === SyntaxKind.PropertyAccessExpression
    ) {
      const name = arg.getText().split(".").pop() || "id";
      segments.push(`{${name}}`);
      continue;
    }

    warnings.push(
      `${sf.getFilePath()}:${call.getStartLineNumber()} - ` +
        `cannot resolve argument "${arg.getText()}" (${arg.getKindName()})`,
    );
    return null;
  }

  return segments;
}

function mergePath(
  existing: string[],
  incoming: string[],
  warnings: string[],
): string[] {
  const merged = [...existing];
  const len = Math.min(merged.length, incoming.length);
  for (let i = 1; i < len; i += 2) {
    const existingParam = merged[i].match(/^\{(\w+)\}$/)?.[1];
    const incomingParam = incoming[i].match(/^\{(\w+)\}$/)?.[1];
    if (!existingParam || !incomingParam) continue;
    if (
      PLACEHOLDER_PARAMS.has(existingParam) &&
      !PLACEHOLDER_PARAMS.has(incomingParam)
    ) {
      merged[i] = incoming[i];
    }
  }

  // Collection-position collisions (even indices). Warn on any differing
  // dynamic collection identifier - generic or not. The CLI does not assess
  // whether the two identifiers refer to the same logical collection.
  for (let i = 0; i < len; i += 2) {
    const existingColl = merged[i];
    const incomingColl = incoming[i];

    if (!isDynamicSegment(existingColl) || !isDynamicSegment(incomingColl)) {
      continue;
    }
    if (existingColl === incomingColl) {
      continue;
    }

    const existingName = existingColl.slice(1, -1);
    const incomingName = incomingColl.slice(1, -1);
    const genericNote =
      GENERIC_COLLECTION_PARAMS.has(existingName) &&
      GENERIC_COLLECTION_PARAMS.has(incomingName)
        ? " (both are known generic names)"
        : "";

    warnings.push(
      `Dynamic collection name collision at segment ${i} in ` +
        `"${incoming.join("/")}": "${existingColl}" vs "${incomingColl}"${genericNote}. ` +
        `Keeping "${existingColl}". The CLI does not assess whether these refer ` +
        `to the same collection; manual review is required.`,
    );
  }
  return merged;
}

export function buildTree(
  paths: string[][],
  warnings: string[],
): DiscoveredCollection[] {
  const roots: DiscoveredCollection[] = [];

  for (const segments of paths) {
    // Reject malformed input rather than silently dropping the trailing
    // segment or crashing on an empty path. discoverStructure pads odd-length
    // paths before calling buildTree, so this only triggers on direct misuse.
    if (segments.length === 0 || segments.length % 2 !== 0) {
      warnings.push(
        `Malformed path ignored: "${segments.join("/")}" ` +
          `(expected a non-empty, even-length path).`,
      );
      continue;
    }

    // Root-Collection-Name prüfen, bevor irgendetwas gebaut wird
    const rootCollectionName = segments[0];
    if (rootCollectionName.startsWith("{")) {
      warnings.push(
        `Dynamic collection name ignored: "${segments.join("/")}". ` +
          `Refactor to a static collection name, or add it manually to rules.config.json.`,
      );
      continue;
    }

    let siblings = roots;
    for (let i = 0; i < segments.length - 1; i += 2) {
      const collectionName = segments[i];
      const paramName = segments[i + 1];

      // Match collection and document segments
      let node = siblings.find((n) => {
        const parts = n.path.split("/");

        return (
          parts.length === 2 &&
          segmentKey(parts[0]) === segmentKey(collectionName) &&
          segmentKey(parts[1]) === segmentKey(paramName)
        );
      });

      if (!node) {
        node = { path: `${collectionName}/${paramName}`, children: [] };
        siblings.push(node);
      } else {
        // Prefer more descriptive param names over generic ones
        const existingParts = node.path.split("/");
        const existingParam = existingParts[1].replace(/[{}]/g, "");
        const incomingParam = paramName.replace(/[{}]/g, "");

        if (
          isDynamicSegment(existingParts[1]) &&
          isDynamicSegment(paramName) &&
          PLACEHOLDER_PARAMS.has(existingParam) &&
          !PLACEHOLDER_PARAMS.has(incomingParam)
        ) {
          node.path = `${existingParts[0]}/${paramName}`;
        }
      }

      siblings = node.children;
    }
  }

  return roots;
}

export function discoverStructure(
  pattern: string,
  onProgress?: (current: number, total: number) => void,
): DiscoveryResult {
  const project = new Project({ tsConfigFilePath: "tsconfig.json" });
  project.addSourceFilesAtPaths(pattern);

  // Match any node_modules folder anywhere in the tree — handles the
  // top-level one plus nested ones like functions/node_modules and
  // emulator-tests/node_modules. ts-morph returns forward slashes on
  // every platform, so the leading/trailing slash form is safe.
  const isInsideNodeModules = (filePath: string): boolean =>
    filePath.includes("/node_modules/");

  const rawPaths: string[][] = [];
  const warnings: string[] = [];
  let docCallsFound = 0;
  let collectionCallsFound = 0;

  const sourceFiles = project
    .getSourceFiles(pattern)
    .filter((sf: SourceFile) => !isInsideNodeModules(sf.getFilePath()));

  let index = 0;

  for (const sf of sourceFiles) {
    index++;
    if (onProgress) onProgress(index, sourceFiles.length);

    if (isInsideNodeModules(sf.getFilePath())) continue;

    const calls = sf.getDescendantsOfKind(SyntaxKind.CallExpression);

    for (const call of calls) {
      const callee = call.getExpression();

      // Only detect modular Firebase SDK function calls.
      // Ignore method calls such as db.doc() and db.collection().
      if (callee.getKind() !== SyntaxKind.Identifier) continue;

      const shortName = callee.getText();

      if (shortName !== "doc" && shortName !== "collection") continue;

      if (shortName === "doc") docCallsFound++;
      else collectionCallsFound++;

      const args = call.getArguments();
      if (args.length === 0) continue;

      const segments = extractSegments(args, sf, call, warnings);
      if (!segments || segments.length === 0) continue;

      // `collection(db, "Users")` produces odd-length; pad with placeholder
      if (segments.length % 2 === 1) {
        segments.push("{docId}");
      }

      rawPaths.push(segments);
    }
  }

  // Dedupe by normalized path, preserving static document IDs
  const unique = new Map<string, string[]>();
  for (const path of rawPaths) {
    const key = pathKey(path);
    const existing = unique.get(key);
    if (!existing) {
      unique.set(key, path);
    } else {
      unique.set(key, mergePath(existing, path, warnings));
    }
  }

  const collections = buildTree(Array.from(unique.values()), warnings);

  return {
    collections,
    filesScanned: sourceFiles.length,
    docCallsFound,
    collectionCallsFound,
    uniquePaths: unique.size,
    warnings,
  };
}
