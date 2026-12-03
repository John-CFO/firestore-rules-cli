export {};
declare const db: any;
declare const userId: string;
declare function doc(...args: any[]): any;

doc(db, "users", userId);
