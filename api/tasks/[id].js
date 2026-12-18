import { getDB } from "../../src/db.js";
import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../../src/response.js";
import {
    validateId,
    validateTask,
    ValidationError
} from "../../src/validation.js";

export default async function handler(req, res) {
    try {
        const id = validateId(req.query.id);
        const sql = getDB();

        const existing = await sql`
            SELECT t.*
            FROM tasks t
            JOIN plans p ON p.id = t.plan_id
            WHERE t.id = ${id}
              AND t.deleted_at IS NULL
              AND p.deleted_at IS NULL
        `;

        if (!existing.length) {
            return failure(res, 404, "NOT_FOUND", "Task not found");
        }

        const current = existing[0];

        if (req.method === "GET") {
            return success(res, current);
        }

        if (req.method === "PUT") {
            const body = typeof req.body === "string"
                ? JSON.parse(req.body)
                : req.body;

            const t = validateTask({
                ...body,
                plan_id: current.plan_id
            });

            const rows = await sql`
                UPDATE tasks
                SET title = ${t.title},
                    description = ${t.description},
                    due_date = ${t.due_date},
                    priority = ${t.priority},
                    tags = ${t.tags}::text[],
                    estimated_minutes = ${t.estimated_minutes},
                    updated_at = NOW()
                WHERE id = ${id}
                  AND deleted_at IS NULL
                  AND EXISTS (
                      SELECT 1 FROM plans p
                      WHERE p.id = tasks.plan_id
                        AND p.deleted_at IS NULL
                  )
                RETURNING *
            `;

            if (!rows.length) {
                return failure(res, 404, "NOT_FOUND", "Task not found");
            }

            return success(res, rows[0]);
        }

        if (req.method === "PATCH") {
            const body = typeof req.body === "string"
                ? JSON.parse(req.body)
                : req.body;

            if (body?.action === "complete") {
                if (!Number.isInteger(body.completion_cycle) ||
                    body.completion_cycle < 1) {
                    return failure(
                        res, 400, "INVALID_CYCLE",
                        "Completion cycle required"
                    );
                }

                if (body.completion_cycle !== current.completion_cycle) {
                    return failure(
                        res, 409, "STALE_REQUEST",
                        "Completion cycle changed"
                    );
                }
                const rows = await sql`
                    WITH updated AS (
                        UPDATE tasks
                        SET status = 'completed',
                            completed_at = NOW(),
                            updated_at = NOW()
                        WHERE id = ${id}
                          AND status = 'pending'
                          AND completion_cycle = ${body.completion_cycle}
                          AND deleted_at IS NULL
                          AND EXISTS (
                              SELECT 1 FROM plans p
                              WHERE p.id = tasks.plan_id
                                AND p.deleted_at IS NULL
                          )
                        RETURNING *
                    ),
                    event AS (
                        INSERT INTO completion_events (
                            task_id,
                            completion_cycle,
                            idempotency_key
                        )
                        SELECT
                            id,
                            completion_cycle,
                            id::text || ':' || completion_cycle::text
                        FROM updated
                        RETURNING task_id
                    )
                    SELECT updated.*
                    FROM updated
                    JOIN event ON event.task_id = updated.id
                `;

                if (rows.length) {
                    return success(res, {
                        task: rows[0],
                        duplicate: false
                    });
                }

                const latest = await sql`
                    SELECT t.*
                    FROM tasks t
                    JOIN plans p ON p.id = t.plan_id
                    WHERE t.id = ${id}
                      AND t.deleted_at IS NULL
                      AND p.deleted_at IS NULL
                `;

                if (!latest.length) {
                    return failure(res, 404, "NOT_FOUND", "Task not found");
                }

                if (latest[0].completion_cycle !== body.completion_cycle) {
                    return failure(
                        res, 409, "STALE_REQUEST",
                        "Completion cycle changed"
                    );
                }

                if (latest[0].status !== "completed") {
                    return failure(res, 409, "STATE_CHANGED", "Retry request");
                }

                return success(res, {
                    task: latest[0],
                    duplicate: true
                });
            }

            if (body?.action === "reopen") {
                const rows = await sql`
                    UPDATE tasks
                    SET status = 'pending',
                        completed_at = NULL,
                        completion_cycle = completion_cycle + 1,
                        updated_at = NOW()
                    WHERE id = ${id}
                      AND status = 'completed'
                      AND deleted_at IS NULL
                      AND EXISTS (
                          SELECT 1 FROM plans p
                          WHERE p.id = tasks.plan_id
                            AND p.deleted_at IS NULL
                      )
                    RETURNING *
                `;

                if (rows.length) {
                    return success(res, rows[0]);
                }

                const latest = await sql`
                    SELECT t.*
                    FROM tasks t
                    JOIN plans p ON p.id = t.plan_id
                    WHERE t.id = ${id}
                      AND t.deleted_at IS NULL
                      AND p.deleted_at IS NULL
                `;

                if (!latest.length) {
                    return failure(res, 404, "NOT_FOUND", "Task not found");
                }

                return success(res, latest[0]);
            }

            return failure(
                res, 400, "INVALID_ACTION", "Invalid task action"
            );
        }

        if (req.method === "DELETE") {
            const rows = await sql`
                UPDATE tasks
                SET deleted_at = NOW(),
                    updated_at = NOW()
                WHERE id = ${id}
                  AND deleted_at IS NULL
                  AND EXISTS (
                      SELECT 1 FROM plans p
                      WHERE p.id = tasks.plan_id
                        AND p.deleted_at IS NULL
                  )
                RETURNING id
            `;

            if (!rows.length) {
                return failure(res, 404, "NOT_FOUND", "Task not found");
            }

            return success(res, {
                id,
                deleted: true
            });
        }

        return methodNotAllowed(
            res, ["GET", "PUT", "PATCH", "DELETE"]
        );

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
