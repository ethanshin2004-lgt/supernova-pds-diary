import { neon, types } from "@neondatabase/serverless";

// PostgreSQL DATE: preserve calendar dates without timezone conversion.
types.setTypeParser(1082, value => value);

let client;

export function getDB() {
    if (!process.env.DATABASE_URL) {
        throw new Error("Database configuration missing");
    }

    if (!client) {
        client = neon(process.env.DATABASE_URL);
    }

    return client;
}
