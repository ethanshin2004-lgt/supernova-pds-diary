import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getDB } from "../src/db.js";
import plans from "../api/plans.js";
import tasks from "../api/tasks.js";
import detail from "../api/tasks/[id].js";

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

test("Card 2 - Task management", async (t) => {
    const sql = getDB();
    const marker = `TEST-${randomUUID()}`;

    let planId;
    let taskId;

    try {
        const plan = await request(plans, "POST", {
            title: marker,
            description: "Automated verification",
            start_date: "2026-12-17",
            end_date: "2026-12-24",
            priority: "high",
            success_criteria: "Pass task tests",
            estimated_minutes: 480
        });

        assert.equal(plan.status, 201);
        planId = plan.body.data.id;

        const input = {
            plan_id: planId,
            title: `${marker}-task`,
            description: "Task verification",
            due_date: "2026-12-20",
            priority: "high",
            tags: ["study", "development"],
            estimated_minutes: 60
        };

        await t.test("Create task", async () => {
            const result = await request(tasks, "POST", input);

            assert.equal(result.status, 201);

            taskId = result.body.data.id;

            assert.ok(taskId);
            assert.equal(result.body.data.status, "pending");
        });

        assert.ok(taskId);

        await t.test("Read task", async () => {
            const result = await request(
                detail, "GET", null, { id: taskId }
            );

            assert.equal(result.status, 200);
            assert.equal(result.body.data.id, taskId);
        });

        await t.test("Due date", async () => {
            const rows = await sql`
                SELECT due_date::text AS due_date
                FROM tasks WHERE id = ${taskId}
            `;

            assert.equal(rows[0].due_date, input.due_date);
        });

        await t.test("Priority", async () => {
            const rows = await sql`
                SELECT priority FROM tasks WHERE id = ${taskId}
            `;

            assert.equal(rows[0].priority, "high");
        });

        await t.test("Tags", async () => {
            const rows = await sql`
                SELECT tags FROM tasks WHERE id = ${taskId}
            `;

            assert.deepEqual(rows[0].tags, input.tags);
        });

        await t.test("Estimated minutes", async () => {
            const rows = await sql`
                SELECT estimated_minutes
                FROM tasks WHERE id = ${taskId}
            `;

            assert.equal(rows[0].estimated_minutes, 60);
        });

        await t.test("Update task", async () => {
            const result = await request(
                detail,
                "PUT",
                {
                    ...input,
                    title: `${marker}-updated`,
                    priority: "medium",
                    due_date: "2026-12-22",
                    tags: ["updated"],
                    estimated_minutes: 90
                },
                { id: taskId }
            );

            assert.equal(result.status, 200);
            assert.equal(result.body.data.id, taskId);
            assert.equal(result.body.data.title, `${marker}-updated`);
            assert.equal(result.body.data.estimated_minutes, 90);
            assert.equal(result.body.data.priority, "medium");
            assert.deepEqual(result.body.data.tags, ["updated"]);
        });

        await t.test("Task list", async () => {
            const result = await request(
                tasks, "GET", null, { plan_id: planId }
            );

            assert.equal(result.status, 200);
            assert.ok(result.body.data.some(t => t.id === taskId));
        });

        await t.test("Concurrent completion", async () => {
            const results = await Promise.all(
                Array.from({ length: 5 }, () =>
                    request(
                        detail,
                        "PATCH",
                        { action: "complete", completion_cycle: 1 },
                        { id: taskId }
                    )
                )
            );

            for (const result of results) {
                assert.equal(result.status, 200);
                assert.equal(
                    result.body.data.task.status,
                    "completed"
                );
            }

            assert.equal(
                results.filter(r =>
                    r.body.data.duplicate === false
                ).length,
                1
            );

            const events = await sql`
                SELECT COUNT(*)::int AS count
                FROM completion_events
                WHERE task_id = ${taskId}
            `;

            assert.equal(events[0].count, 1);
        });

        await t.test("Reopen task", async () => {
            const result = await request(
                detail,
                "PATCH",
                { action: "reopen" },
                { id: taskId }
            );

            assert.equal(result.status, 200);
            assert.equal(result.body.data.status, "pending");
            assert.equal(result.body.data.completed_at, null);
            assert.equal(result.body.data.completion_cycle, 2);
        });

        
        await t.test("Stale completion rejected", async () => {
            const result = await request(
                detail,
                "PATCH",
                {
                    action: "complete",
                    completion_cycle: 1
                },
                { id: taskId }
            );

            assert.equal(result.status, 409);

            const rows = await sql
                `SELECT status, completion_cycle
                  FROM tasks WHERE id = ${taskId}`;

            assert.equal(rows[0].status, "pending");
            assert.equal(rows[0].completion_cycle, 2);

            const events = await sql
                `SELECT COUNT(*)::int AS count
                  FROM completion_events
                  WHERE task_id = ${taskId}`;

            assert.equal(events[0].count, 1);
        });

        await t.test("Missing completion cycle rejected", async () => {
            const result = await request(
                detail,
                "PATCH",
                { action: "complete" },
                { id: taskId }
            );

            assert.equal(result.status, 400);
        });

        await t.test("Complete again", async () => {
            const result = await request(
                detail,
                "PATCH",
                { action: "complete", completion_cycle: 2 },
                { id: taskId }
            );

            assert.equal(result.status, 200);
            assert.equal(result.body.data.task.status, "completed");

            const events = await sql`
                SELECT COUNT(*)::int AS count
                FROM completion_events
                WHERE task_id = ${taskId}
            `;

            assert.equal(events[0].count, 2);
        });

        await t.test("Invalid input rejected", async () => {
            const result = await request(tasks, "POST", {
                ...input,
                estimated_minutes: -10
            });

            assert.equal(result.status, 400);
        });

        await t.test("Soft delete task", async () => {
            const result = await request(
                detail, "DELETE", null, { id: taskId }
            );

            assert.equal(result.status, 200);
            assert.equal(result.body.data.deleted, true);

            const read = await request(
                detail, "GET", null, { id: taskId }
            );

            assert.equal(read.status, 404);

            const list = await request(
                tasks, "GET", null, { plan_id: planId }
            );

            assert.equal(list.status, 200);
            assert.equal(list.body.data.length, 0);
        });

    } finally {
        if (planId) {
            await sql.transaction([
                sql`DELETE FROM completion_events
                    WHERE task_id IN (
                        SELECT id FROM tasks WHERE plan_id = ${planId}
                    )`,
                sql`DELETE FROM tasks WHERE plan_id = ${planId}`,
                sql`DELETE FROM plan_revisions WHERE plan_id = ${planId}`,
                sql`DELETE FROM plans WHERE id = ${planId}`
            ]);

            console.log("[CLEANUP] Test data removed");
        }
    }
});
