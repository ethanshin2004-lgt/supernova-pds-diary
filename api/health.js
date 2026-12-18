import { getDB } from "../src/db.js";
import {
    success,
    methodNotAllowed,
    serverError
} from "../src/response.js";

export default async function handler(req, res) {
    if (req.method !== "GET") {
        return methodNotAllowed(res, ["GET"]);
    }

    try {
        const sql = getDB();

        await sql`SELECT 1`;

        return success(res, {
            service: "SUPERNOVA PDS Diary",
            database: "connected",
            status: "healthy"
        });
    } catch (error) {
        return serverError(res, error);
    }
}
