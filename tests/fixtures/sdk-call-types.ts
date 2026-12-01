export {};

declare const db: any;

declare function doc(...args: any[]): any;
declare function collection(...args: any[]): any;

// Firebase Admin SDK – must be ignored
db.doc("adminUsers/admin-user");
db.collection("adminUsers");
db.collection("adminUsers").doc("admin-user");

// Firebase Modular SDK – must be detected
doc(db, "clientUsers", "client-user");
collection(db, "clientProjects");
