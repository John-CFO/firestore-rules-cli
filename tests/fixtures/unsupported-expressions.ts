export {};

declare const db: any;
declare const uid: string;
declare const cond: boolean;

declare function doc(...args: any[]): any;

// Template literal with substitution
doc(db, "users", `user-${uid}`);

// Binary expression
doc(db, "users", "user-" + uid);

// Conditional expression
doc(db, "users", cond ? "a" : "b");
