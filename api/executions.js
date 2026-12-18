import { getDB } from "../src/db.js";
import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../src/response.js";
import {
    validateId,
    validateExecution,
    ValidationError
} from "../src/validation.js";

export default async function handler(req, res) {
    try {
        const sql = getDB();

        if (req.method === "GET") {
            const taskId = validateId(req.query.task_id);

            const rows = await sql`
                SELECT e.*
                FROM execution_logs e
                JOIN tasks t ON t.id = e.task_id
                JOIN plans p ON p.id = t.plan_id
                WHERE e.task_id = ${taskId}
                  AND t.deleted_at IS NULL
                  AND p.deleted_at IS NULL
                ORDER BY e.started_at ASC, e.id ASC
            `;

            return success(res, rows);
        }

        if (req.method === "POST") {
            const body = typeof req.body === "string"
                ? JSON.parse(req.body)
                : req.body;

            const e = validateExecution(body);

            const rows = await sql`
                INSERT INTO execution_logs (
                    task_id,
                    started_at,
                    ended_at,
                    actual_minutes,
                    blocker_reason,
                    notes
                )
                SELECT
                    t.id,
                    ${e.started_at}::timestamptz,
                    ${e.ended_at}::timestamptz,
                    ${e.actual_minutes}::integer,
                    ${e.blocker_reason},
                    ${e.notes}
                FROM tasks t
                JOIN plans p ON p.id = t.plan_id
                WHERE t.id = ${e.task_id}
                  AND t.deleted_at IS NULL
                  AND p.deleted_at IS NULL
                RETURNING *
            `;

            if (!rows.length) {
                return failure(
                    res, 404, "NOT_FOUND", "Task not found"
                );
            }

            return success(res, rows[0], 201);
        }

        return methodNotAllowed(res, ["GET", "POST"]);

    } catch (error) {
        if (error instanceof ValidationError ||
            error instanceof SyntaxError) {
            return failure(
                res, 400, "INVALID_INPUT",
                "Invalid execution input"
            );
        }

        return serverError(res, error);
    }
}
