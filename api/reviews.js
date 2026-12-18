import { getDB } from "../src/db.js";
import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../src/response.js";
import {
    validateId,
    ValidationError
} from "../src/validation.js";
import {
    createReviewSummary
} from "../src/review-summary.js";

export default async function handler(req, res) {
    try {
        if (req.method !== "GET") {
            return methodNotAllowed(res, ["GET"]);
        }

        const planId = validateId(req.query.plan_id);
        const sql = getDB();

        const [plans, tasks, executions, reviews] =
            await sql.transaction([
                sql`
                    SELECT *
                    FROM plans
                    WHERE id = ${planId}
                      AND deleted_at IS NULL
                `,
                sql`
                    SELECT
                        tasks.id,
                        tasks.plan_id,
                        tasks.title,
                        tasks.description,
                        to_char(tasks.due_date, 'YYYY-MM-DD') AS due_date,
                        tasks.priority,
                        tasks.tags,
                        tasks.estimated_minutes,
                        tasks.status,
                        tasks.completion_cycle,
                        tasks.completed_at,
                        tasks.created_at,
                        tasks.updated_at,
                        tasks.deleted_at
                    FROM tasks
                    WHERE plan_id = ${planId}
                      AND deleted_at IS NULL
                    ORDER BY due_date ASC, id ASC
                `,
                sql`
                    SELECT e.*
                    FROM execution_logs e
                    JOIN tasks t ON t.id = e.task_id
                    WHERE t.plan_id = ${planId}
                      AND t.deleted_at IS NULL
                    ORDER BY e.started_at ASC, e.id ASC
                `,
                sql`
                    SELECT *
                    FROM reviews
                    WHERE plan_id = ${planId}
                    ORDER BY created_at DESC, id ASC
                `
            ], {
                isolationLevel: "RepeatableRead",
                readOnly: true
            });

        if (!plans.length) {
            return failure(
                res, 404, "NOT_FOUND", "Plan not found"
            );
        }

        return success(res, {
            plan: plans[0],
            ...createReviewSummary(tasks, executions),
            reviews
        });

    } catch (error) {
        if (error instanceof ValidationError) {
            return failure(
                res, 400, "INVALID_INPUT", "Invalid plan ID"
            );
        }

        return serverError(res, error);
    }
}
