export {};

declare const db: any;
declare const uid: string;
declare const userId: string;
declare const docId: string;
declare function doc(...args: any[]): any;

doc(db, "users", uid);
doc(db, "users", userId);
doc(db, "users", docId);
