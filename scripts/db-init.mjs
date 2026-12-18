import "dotenv/config";
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

const schema = fs.readFileSync(
    new URL("../database/schema.sql", import.meta.url),
    "utf8"
).replace(/^\uFEFF/, "");

const statements = schema
    .split(";")
    .map(statement => statement.trim())
    .filter(Boolean);

try {
    await sql.transaction(
        statements.map(statement => sql.query(statement, []))
    );

    console.log("[PASS] Database schema initialized");
    console.log("SQL statements:", statements.length);
} catch (error) {
    console.error("[FAIL] Schema initialization failed");
    console.error("Error type:", error.name);
    console.error("Error code:", error.code ?? "unknown");
    process.exitCode = 1;
}
