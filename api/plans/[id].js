import { getDB } from "../../src/db.js";
import {
    success,
    failure,
    methodNotAllowed,
    serverError
} from "../../src/response.js";
import {
    validateId,
    validatePlan,
    ValidationError
} from "../../src/validation.js";

export default async function handler(req, res) {
    try {
        const id = validateId(req.query.id);
        const sql = getDB();

        if (req.method === "GET") {
            const rows = await sql`
                SELECT *
                FROM plans
                WHERE id = ${id}
                  AND deleted_at IS NULL
            `;

            if (!rows.length) {
                return failure(
                    res, 404, "NOT_FOUND", "Plan not found"
                );
            }

            const history = await sql`
                SELECT id, plan_id, version, snapshot, created_at
                FROM plan_revisions
                WHERE plan_id = ${id}
                ORDER BY version ASC
            `;

            return success(res, {
                plan: rows[0],
                history
            });
        }

        if (req.method === "PUT") {
            const body = typeof req.body === "string"
                ? JSON.parse(req.body)
                : req.body;

            const p = validatePlan(body);

            const rows = await sql`
                WITH updated AS (
                    UPDATE plans
                    SET
                        title = ${p.title},
                        description = ${p.description},
                        start_date = ${p.start_date},
                        end_date = ${p.end_date},
                        priority = ${p.priority},
                        success_criteria = ${p.success_criteria},
                        estimated_minutes = ${p.estimated_minutes},
                        improvement = ${p.improvement},
                        version = version + 1,
                        updated_at = NOW()
                    WHERE id = ${id}
                      AND deleted_at IS NULL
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
                        to_jsonb(updated)
                    FROM updated
                    RETURNING plan_id
                )
                SELECT updated.*
                FROM updated
                JOIN history ON history.plan_id = updated.id
            `;

            if (!rows.length) {
                return failure(
                    res, 404, "NOT_FOUND", "Plan not found"
                );
            }

            return success(res, rows[0]);
        }

        if (req.method === "DELETE") {
            const rows = await sql`
                UPDATE plans
                SET deleted_at = NOW(),
                    updated_at = NOW()
                WHERE id = ${id}
                  AND deleted_at IS NULL
                RETURNING id
            `;

            if (!rows.length) {
                return failure(
                    res, 404, "NOT_FOUND", "Plan not found"
                );
            }

            return success(res, {
                id,
                deleted: true
            });
        }

        return methodNotAllowed(
            res, ["GET", "PUT", "DELETE"]
        );

    } catch (error) {
        if (error instanceof ValidationError ||
            error instanceof SyntaxError) {
            return failure(
                res, 400, "INVALID_INPUT", "Invalid plan input"
            );
        }

        return serverError(res, error);
    }
}
