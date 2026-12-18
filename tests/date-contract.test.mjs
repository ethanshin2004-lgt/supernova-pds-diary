import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { getDB } from "../src/db.js";

test("Database DATE and TIMESTAMPTZ contract", async (t) => {
    const sql = getDB();

    const [row] = await sql`
        SELECT
            DATE '2026-12-17' AS start_date,
            DATE '2026-12-31' AS end_date,
            DATE '2027-01-01' AS next_year,
            DATE '2028-02-29' AS leap_date,
            TIMESTAMPTZ '2026-12-17 09:00:00+09' AS timestamp
    `;

    await t.test("DATE returned as string", () => {
        assert.equal(typeof row.start_date, "string");
    });

    await t.test("Original calendar date preserved", () => {
        assert.equal(row.start_date, "2026-12-17");
    });

    await t.test("End date preserved", () => {
        assert.equal(row.end_date, "2026-12-31");
    });

    await t.test("Year boundary preserved", () => {
        assert.equal(row.next_year, "2027-01-01");
    });

    await t.test("Leap year date preserved", () => {
        assert.equal(row.leap_date, "2028-02-29");
    });

    await t.test("TIMESTAMPTZ conversion unchanged", () => {
        assert.equal(
            new Date(row.timestamp).toISOString(),
            "2026-12-17T00:00:00.000Z"
        );
    });
});
