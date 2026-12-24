/**
 * True when a write was refused because other rows still reference this one.
 * PostgreSQL 18 reports ON DELETE RESTRICT as 23001, which Prisma 5 doesn't map
 * to P2003, so the raw code is checked as well.
 */
export function isForeignKeyError(err) {
  return ["P2003", "P2014"].includes(err?.code) || /code: "2300[13]"|2350[13]/.test(err?.message ?? "");
}
