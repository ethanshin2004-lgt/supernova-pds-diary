import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getDB } from "../src/db.js";
import plans from "../api/plans.js";
import tasks from "../api/tasks.js";
import executions from "../api/executions.js";

async function request(handler, method, body, query = {}) {
    const req = { method, body, query };

    const res = {
        statusCode: 200,
        payload: null,

        setHeader() {
            return this;
        },

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.payload = data;
            return this;
        }
    };

    await handler(req, res);

    return {
        status: res.statusCode,
        body: res.payload
    };
}

test("Card 3 - Execution records", async (t) => {
    const sql = getDB();
    const marker = `TEST-${randomUUID()}`;

    let planId;
    let taskId;

    try {
        const plan = await request(plans, "POST", {
            title: marker,
            start_date: "2026-12-17",
            end_date: "2026-12-24",
            priority: "high",
            success_criteria: "Verify execution records",
            estimated_minutes: 180
        });

        assert.equal(plan.status, 201);
        planId = plan.body.data.id;

        const task = await request(tasks, "POST", {
            plan_id: planId,
            title: `${marker}-task`,
            due_date: "2026-12-20",
            priority: "high",
            tags: ["test"],
            estimated_minutes: 60
        });

        assert.equal(task.status, 201);
        taskId = task.body.data.id;

        const original = await sql`
            SELECT snapshot
            FROM plan_revisions
            WHERE plan_id = ${planId}
              AND version = 1
        `;

        const input = {
            task_id: taskId,
            started_at: "2026-12-17T09:00:00+09:00",
            ended_at: "2026-12-17T10:15:00+09:00",
            blocker_reason: "Database connection issue",
            notes: "Execution verification"
        };

        let executionId;

        await t.test("Create execution record", async () => {
            const result = await request(
                executions, "POST", input
            );

            assert.equal(result.status, 201);

            executionId = result.body.data.id;
            assert.ok(executionId);
        });

        assert.ok(executionId);

        await t.test("Start and end timestamps", async () => {
            const rows = await sql`
                SELECT started_at, ended_at
                FROM execution_logs
                WHERE id = ${executionId}
            `;

            assert.equal(
                new Date(rows[0].started_at).toISOString(),
                "2026-12-17T00:00:00.000Z"
            );

            assert.equal(
                new Date(rows[0].ended_at).toISOString(),
                "2026-12-17T01:15:00.000Z"
            );
        });

        await t.test("Actual minutes calculation", async () => {
            const rows = await sql`
                SELECT actual_minutes
                FROM execution_logs
                WHERE id = ${executionId}
            `;

            assert.equal(rows[0].actual_minutes, 75);
        });

        await t.test("Blocker reason preserved", async () => {
            const rows = await sql`
                SELECT blocker_reason
                FROM execution_logs
                WHERE id = ${executionId}
            `;

            assert.equal(
                rows[0].blocker_reason,
                input.blocker_reason
            );
        });

        await t.test("Multiple execution records", async () => {
            const second = await request(
                executions,
                "POST",
                {
                    ...input,
                    started_at: "2026-12-17T10:30:00+09:00",
                    ended_at: "2026-12-17T11:00:00+09:00",
                    blocker_reason: ""
                }
            );

            const third = await request(
                executions,
                "POST",
                {
                    ...input,
                    started_at: "2026-12-17T11:15:00+09:00",
                    ended_at: "2026-12-17T11:30:00+09:00",
                    blocker_reason: ""
                }
            );

            assert.equal(second.status, 201);
            assert.equal(third.status, 201);

            const list = await request(
                executions,
                "GET",
                null,
                { task_id: taskId }
            );

            assert.equal(list.status, 200);
            assert.equal(list.body.data.length, 3);

            const total = list.body.data.reduce(
                (sum, row) => sum + row.actual_minutes,
                0
            );

            assert.equal(total, 120);
        });

        await t.test("Task estimate unchanged", async () => {
            const rows = await sql`
                SELECT estimated_minutes
                FROM tasks
                WHERE id = ${taskId}
            `;

            assert.equal(rows[0].estimated_minutes, 60);
        });

        await t.test("Original plan unchanged", async () => {
            const rows = await sql`
                SELECT estimated_minutes, version
                FROM plans
                WHERE id = ${planId}
            `;

            assert.equal(rows[0].estimated_minutes, 180);
            assert.equal(rows[0].version, 1);

            const history = await sql`
                SELECT snapshot
                FROM plan_revisions
                WHERE plan_id = ${planId}
                ORDER BY version
            `;

            assert.equal(history.length, 1);

            assert.deepEqual(
                history[0].snapshot,
                original[0].snapshot
            );
        });

        await t.test("Invalid time range rejected", async () => {
            const result = await request(
                executions,
                "POST",
                {
                    ...input,
                    ended_at: "2026-12-17T08:00:00+09:00"
                }
            );

            assert.equal(result.status, 400);
        });

        await t.test("Invalid timestamp rejected", async () => {
            const result = await request(
                executions,
                "POST",
                {
                    ...input,
                    started_at: "invalid-date"
                }
            );

            assert.equal(result.status, 400);
        });

        await t.test("Unknown task rejected", async () => {
            const result = await request(
                executions,
                "POST",
                {
                    ...input,
                    task_id: randomUUID()
                }
            );

            assert.equal(result.status, 404);
        });

    } finally {
        if (planId) {
            await sql.transaction([
                sql`DELETE FROM execution_logs
                    WHERE task_id IN (
                        SELECT id FROM tasks
                        WHERE plan_id = ${planId}
                    )`,
                sql`DELETE FROM completion_events
                    WHERE task_id IN (
                        SELECT id FROM tasks
                        WHERE plan_id = ${planId}
                    )`,
                sql`DELETE FROM tasks
                    WHERE plan_id = ${planId}`,
                sql`DELETE FROM plan_revisions
                    WHERE plan_id = ${planId}`,
                sql`DELETE FROM plans
                    WHERE id = ${planId}`
            ]);

            console.log("[CLEANUP] Test data removed");
        }
    }
});
