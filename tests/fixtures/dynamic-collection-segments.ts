export {};

declare const db: any;
declare const uid: string;
declare const userId: string;

declare function doc(...args: any[]): any;

doc(db, "accounts", uid);
doc(db, "accounts", userId);
