import { getDB } from "../src/db.js";
import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../src/response.js";
import {
    validatePlan,
    ValidationError
} from "../src/validation.js";

export default async function handler(req, res) {
    try {
        const sql = getDB();

        if (req.method === "GET") {
            const plans = await sql`
                SELECT *
                FROM plans
                WHERE deleted_at IS NULL
                ORDER BY created_at DESC, id ASC
            `;

            return success(res, plans);
        }

        if (req.method === "POST") {
            const body = typeof req.body === "string"
                ? JSON.parse(req.body)
                : req.body;

            const p = validatePlan(body);

            const rows = await sql`
                WITH created AS (
                    INSERT INTO plans (
                        title,
                        description,
                        start_date,
                        end_date,
                        priority,
                        success_criteria,
                        estimated_minutes,
                        improvement
                    )
                    VALUES (
                        ${p.title},
                        ${p.description},
                        ${p.start_date},
                        ${p.end_date},
                        ${p.priority},
                        ${p.success_criteria},
                        ${p.estimated_minutes},
                        ${p.improvement}
                    )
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
                )
                SELECT created.*
                FROM created
                JOIN history ON history.plan_id = created.id
            `;

            return success(res, rows[0], 201);
        }

        return methodNotAllowed(res, ["GET", "POST"]);

    } catch (error) {
        if (error instanceof ValidationError ||
            error instanceof SyntaxError) {
            return failure(res, 400, "INVALID_INPUT", "Invalid plan input");
        }

        return serverError(res, error);
    }
}
