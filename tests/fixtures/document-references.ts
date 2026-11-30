export {};

declare const db: any;
declare const coupleId: string;
declare const unknownRef: any;

declare function doc(...args: any[]): any;
declare function collection(...args: any[]): any;

function categoriesRef(coupleId: string) {
  return collection(db, "couples", coupleId, "categories");
}

const ref = categoriesRef(coupleId);

doc(ref);

doc(collection(db, "users"));

doc(unknownRef);
