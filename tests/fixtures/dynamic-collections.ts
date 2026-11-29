export {};

declare const db: any;
declare const userId: string;

declare const context: { coupleId: string };
declare const collectionName: string;

declare function doc(...args: any[]): any;
declare function collection(...args: any[]): any;
declare function getUserId(): string;

// Dynamic nested collection name
collection(db, "users", userId, collectionName);

// Property access as dynamic document parameter
doc(db, "users", context.coupleId);

// Type assertion
doc(db, "users", userId as string);

// No-substitution template literal
doc(db, "users", `fixed-user`);

// Unsupported expression: function call
doc(db, "users", getUserId());

// Unsupported path-style string
doc(db, "users/projects");
