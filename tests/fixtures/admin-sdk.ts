export {};

declare const db: any;

db.doc("users/user-123");

db.collection("users");

db.doc("couples/couple-123/categories/category-123");

db.collection("couples").doc("couple-123");
