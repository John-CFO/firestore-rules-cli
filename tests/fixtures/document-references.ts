export {};

declare const db: any;
declare const unknownRef: any;

declare function doc(...args: any[]): any;
declare function collection(...args: any[]): any;

const categoriesRef = collection(db, "couples", "couple-123", "categories");

doc(categoriesRef);

doc(collection(db, "users"));

doc(unknownRef);
