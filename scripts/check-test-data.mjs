import "dotenv/config";
import { getDB } from "../src/db.js";

const sql = getDB();

const rows = await sql`
    SELECT COUNT(*)::int AS remaining_test_plans
    FROM plans
    WHERE title LIKE 'TEST-%'
`;

console.table(rows);
