import "dotenv/config";
import assert from "node:assert/strict";
import { neon, types } from "@neondatabase/serverless";

types.setTypeParser(1082, value => value);

const sql = neon(process.env.DATABASE_URL);

const rows = await sql`
    SELECT
        DATE '2026-12-17' AS sample_date,
        DATE '2026-12-31' AS end_date,
        TIMESTAMPTZ '2026-12-17 09:00:00+09' AS sample_timestamp
`;

console.log("DATE:", rows[0].sample_date);
console.log("DATE type:", typeof rows[0].sample_date);
console.log("End date:", rows[0].end_date);
console.log("TIMESTAMPTZ:", rows[0].sample_timestamp);

assert.equal(rows[0].sample_date, "2026-12-17");
assert.equal(rows[0].end_date, "2026-12-31");

assert.equal(
    new Date(rows[0].sample_timestamp).toISOString(),
    "2026-12-17T00:00:00.000Z"
);

console.log("[PASS] DATE preserved as YYYY-MM-DD");
console.log("[PASS] TIMESTAMPTZ conversion unchanged");
