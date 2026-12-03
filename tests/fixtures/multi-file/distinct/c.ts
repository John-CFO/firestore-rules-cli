export {};
declare const db: any;
declare function doc(...args: any[]): any;

doc(db, "users", "user-123");
