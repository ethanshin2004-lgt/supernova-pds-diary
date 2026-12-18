import { getDB } from "../src/db.js";

import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../src/response.js";

import {
    validateReview,
    ValidationError
} from "../src/validation.js";

export default async function handler(req, res) {
    try {
        if (req.method !== "POST") {
            return methodNotAllowed(res, ["POST"]);
        }

        const body = typeof req.body === "string"
            ? JSON.parse(req.body)
            : req.body;

        const review = validateReview(body);
        const sql = getDB();

        const rows = await sql`
            INSERT INTO reviews (
                plan_id,
                period_start,
                period_end,
                reflection,
                improvement
            )
            SELECT
                p.id,
                ${review.period_start}::date,
                ${review.period_end}::date,
                ${review.reflection},
                ${review.improvement}
            FROM plans p
            WHERE p.id = ${review.plan_id}
              AND p.deleted_at IS NULL
            RETURNING
                id,
                plan_id,
                next_plan_id,
                to_char(period_start, 'YYYY-MM-DD') AS period_start,
                to_char(period_end, 'YYYY-MM-DD') AS period_end,
                reflection,
                improvement,
                created_at,
                updated_at
        `;

        if (!rows.length) {
            return failure(
                res,
                404,
                "NOT_FOUND",
                "Plan not found"
            );
        }

        return success(res, rows[0], 201);

    } catch (error) {
        if (
            error instanceof ValidationError ||
            error instanceof SyntaxError
        ) {
            return failure(
                res,
                400,
                "INVALID_INPUT",
                "Invalid review data"
            );
        }

        return serverError(res, error);
    }
}
