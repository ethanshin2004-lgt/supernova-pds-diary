import { filterTasks } from "../src/task-query.js";
import { getDB } from "../src/db.js";
import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../src/response.js";
import {
    validateId,
    validateTask,
    ValidationError
} from "../src/validation.js";

export default async function handler(req, res) {
    try {
        const sql = getDB();

        if (req.method === "GET") {
            const planId = validateId(req.query.plan_id);

            const rows = await sql`
                SELECT t.*
                FROM tasks t
                JOIN plans p ON p.id = t.plan_id
                WHERE t.plan_id = ${planId}
                  AND t.deleted_at IS NULL
                  AND p.deleted_at IS NULL
                ORDER BY t.created_at DESC, t.id ASC
            `;

            return success(res, filterTasks(rows, req.query));
        }

        if (req.method === "POST") {
            const body = typeof req.body === "string"
                ? JSON.parse(req.body)
                : req.body;

            const t = validateTask(body);

            const rows = await sql`
                INSERT INTO tasks (
                    plan_id,
                    title,
                    description,
                    due_date,
                    priority,
                    tags,
                    estimated_minutes
                )
                SELECT
                    p.id,
                    ${t.title},
                    ${t.description},
                    ${t.due_date}::date,
                    ${t.priority},
                    ${t.tags}::text[],
                    ${t.estimated_minutes}::integer
                FROM plans p
                WHERE p.id = ${t.plan_id}
                  AND p.deleted_at IS NULL
                RETURNING *
            `;

            if (!rows.length) {
                return failure(
                    res, 404, "NOT_FOUND", "Plan not found"
                );
            }

            return success(res, rows[0], 201);
        }

        return methodNotAllowed(res, ["GET", "POST"]);

    } catch (error) {
        if (error instanceof ValidationError ||
            error instanceof SyntaxError) {
            return failure(
                res, 400, "INVALID_INPUT", "Invalid task input"
            );
        }

        return serverError(res, error);
    }
}
