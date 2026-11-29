export {};

declare const db: any;
declare const userId: string;
declare const projectId: string;

declare function doc(...args: any[]): any;
declare function collection(...args: any[]): any;

collection(db, "users");
doc(db, "users", "user-123");
doc(db, "users", userId);
collection(db, "users", userId, "projects");
doc(db, "users", userId, "projects", projectId);
