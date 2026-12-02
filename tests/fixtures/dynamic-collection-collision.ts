export {};

declare const db: any;
declare const userId: string;
declare const collA: string;
declare const collB: string;
declare const collectionName: string;
declare const collName: string;
declare const name: string;
declare const docId: string;

declare function doc(...args: any[]): any;

// Case 1: specific vs specific -> warning
doc(db, "users", userId, collA, docId);
doc(db, "users", userId, collB, docId);

// Case 2: generic vs specific -> warning
doc(db, "projects", userId, collectionName, docId);
doc(db, "projects", userId, collA, docId);

// Case 3: generic vs generic (different) -> warning
doc(db, "teams", userId, collectionName, docId);
doc(db, "teams", userId, name, docId);

// Case 4: identical placeholder -> no warning
doc(db, "orders", userId, collA, docId);
doc(db, "orders", userId, collA, docId);

// Case 5: different doc-param names, same collection -> no collection warning
doc(db, "reports", userId, "daily", docId);
doc(db, "reports", userId, "daily", userId);
