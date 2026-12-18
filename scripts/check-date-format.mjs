import "dotenv/config";
import { neon } from "@neondatabase/serverless";
import * as driver from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

const rows = await sql`
    SELECT
        DATE '2026-12-17' AS sample_date,
        to_char(DATE '2026-12-17', 'YYYY-MM-DD') AS date_text
`;

console.log("Timezone:", Intl.DateTimeFormat().resolvedOptions().timeZone);
console.log("Raw date:", rows[0].sample_date);
console.log("JSON date:", JSON.stringify(rows[0].sample_date));
console.log("Expected date:", rows[0].date_text);
console.log("Type parser available:", typeof driver.types?.setTypeParser === "function");
