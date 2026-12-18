import { getDB } from "../src/db.js";

import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../src/response.js";

import {
    validateId,
    validatePlan,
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

        const reviewId = validateId(body?.review_id);

        const plan = validatePlan({
            ...body,
            improvement: ""
        });

        const sql = getDB();

        const rows = await sql`
            WITH selected AS (
                SELECT
                    r.id,
                    r.improvement,
                    gen_random_uuid() AS new_plan_id
                FROM reviews r
                JOIN plans p ON p.id = r.plan_id
                WHERE r.id = ${reviewId}
                  AND r.next_plan_id IS NULL
                  AND p.deleted_at IS NULL
                FOR UPDATE OF r
            ),
            created AS (
                INSERT INTO plans (
                    id,
                    title,
                    description,
                    start_date,
                    end_date,
                    priority,
                    success_criteria,
                    estimated_minutes,
                    improvement
                )
                SELECT
                    new_plan_id,
                    ${plan.title},
                    ${plan.description},
                    ${plan.start_date}::date,
                    ${plan.end_date}::date,
                    ${plan.priority},
                    ${plan.success_criteria},
                    ${plan.estimated_minutes},
                    improvement
                FROM selected
                RETURNING *
            ),
            history AS (
                INSERT INTO plan_revisions (
                    plan_id,
                    version,
                    snapshot
                )
                SELECT
                    id,
                    version,
                    to_jsonb(created)
                FROM created
                RETURNING plan_id
            ),
            linked AS (
                UPDATE reviews r
                SET
                    next_plan_id = c.id,
                    updated_at = NOW()
                FROM created c
                WHERE r.id = ${reviewId}
                  AND r.next_plan_id IS NULL
                RETURNING r.id, r.next_plan_id
            )
            SELECT
                c.id,
                c.title,
                c.description,
                to_char(c.start_date, 'YYYY-MM-DD') AS start_date,
                to_char(c.end_date, 'YYYY-MM-DD') AS end_date,
                c.priority,
                c.success_criteria,
                c.estimated_minutes,
                c.improvement,
                c.version,
                c.created_at,
                c.updated_at,
                l.id AS review_id
            FROM created c
            JOIN history h ON h.plan_id = c.id
            JOIN linked l ON l.next_plan_id = c.id
        `;

        if (rows.length) {
            return success(res, rows[0], 201);
        }

        const existing = await sql`
            SELECT r.next_plan_id
            FROM reviews r
            JOIN plans p ON p.id = r.plan_id
            WHERE r.id = ${reviewId}
              AND p.deleted_at IS NULL
        `;

        if (!existing.length) {
            return failure(
                res,
                404,
                "NOT_FOUND",
                "Review not found"
            );
        }

        return failure(
            res,
            409,
            "ALREADY_LINKED",
            "Next plan already exists"
        );

    } catch (error) {
        if (
            error instanceof ValidationError ||
            error instanceof SyntaxError
        ) {
            return failure(
                res,
                400,
                "INVALID_INPUT",
                "Invalid next plan data"
            );
        }

        return serverError(res, error);
    }
}
