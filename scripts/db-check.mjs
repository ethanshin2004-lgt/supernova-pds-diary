import "dotenv/config";
import { neon } from "@neondatabase/serverless";

try {
    if (!process.env.DATABASE_URL) {
        throw new Error("DATABASE_URL missing");
    }

    const sql = neon(process.env.DATABASE_URL);

    const result = await sql`
        SELECT current_database() AS db,
               NOW() AS server_time
    `;

    console.log("[PASS] Neon database connected");
    console.table(result);
} catch (error) {
    console.error("[FAIL] Database connection failed");
    console.error("Error type:", error.name);
    process.exitCode = 1;
}
