export {};

declare const db: any;
declare const realUserId: string;

declare function doc(...args: any[]): any;
declare function collection(...args: any[]): any;

// IMPORTANT: doc(ref) is placed BEFORE the factory definitions.
// The direct collection() call inside innerFactory is also recorded by
// discoverStructure. Whoever is scanned first determines which identifier
// ends up in the merged tree. Placing the outer call first exposes the
// chained-substitution behaviour instead of masking it under the parameter
// name from the direct call. Do not reorder these declarations.
const ref = outerFactory(realUserId);
doc(ref);

function innerFactory(userId: string) {
  return collection(db, "users", userId);
}

function outerFactory(uid: string) {
  return innerFactory(uid);
}
