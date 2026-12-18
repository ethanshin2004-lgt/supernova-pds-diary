import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { getDB } from "../src/db.js";
import { seoulToday } from "../src/review-summary.js";

import plans from "../api/plans.js";
import tasks from "../api/tasks.js";
import detail from "../api/tasks/[id].js";
import executions from "../api/executions.js";
import reviews from "../api/reviews.js";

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

test("Card 4 - Review API integration", async (t) => {
    const sql = getDB();
    const marker = `TEST-${randomUUID()}`;

    let planId;

    const today = seoulToday();

    function offsetDate(days) {
        const date = new Date(`${today}T00:00:00Z`);
        date.setUTCDate(date.getUTCDate() + days);
        return date.toISOString().slice(0, 10);
    }

    try {
        const plan = await request(plans, "POST", {
            title: marker,
            start_date: offsetDate(-7),
            end_date: offsetDate(7),
            priority: "high",
            success_criteria: "Verify review API",
            estimated_minutes: 300
        });

        assert.equal(plan.status, 201);
        planId = plan.body.data.id;

        async function createTask(name, minutes, due) {
            const result = await request(tasks, "POST", {
                plan_id: planId,
                title: `${marker}-${name}`,
                due_date: due,
                priority: "medium",
                tags: ["test"],
                estimated_minutes: minutes
            });

            assert.equal(result.status, 201);
            return result.body.data.id;
        }

        async function getReview() {
            const result = await request(
                reviews,
                "GET",
                null,
                { plan_id: planId }
            );

            assert.equal(result.status, 200);
            return result.body.data;
        }

        await t.test("Empty plan review", async () => {
            const result = await getReview();

            for (const value of Object.values(result.metrics)) {
                assert.equal(value, 0);
            }
        });

        const a = await createTask("A", 60, offsetDate(-2));
        const b = await createTask("B", 90, offsetDate(-1));
        const c = await createTask("C", 30, offsetDate(-1));
        const d = await createTask("D", 60, today);
        const e = await createTask("E", 60, offsetDate(3));

        const deleted = await createTask(
            "Deleted", 999, offsetDate(-3)
        );

        async function complete(id) {
            return request(
                detail,
                "PATCH",
                {
                    action: "complete",
                    completion_cycle: 1
                },
                { id }
            );
        }

        assert.equal((await complete(a)).status, 200);
        assert.equal((await complete(b)).status, 200);

        async function addLog(id, start, end, blocker) {
            const result = await request(executions, "POST", {
                task_id: id,
                started_at: `${offsetDate(-1)}T${start}:00+09:00`,
                ended_at: `${offsetDate(-1)}T${end}:00+09:00`,
                blocker_reason: blocker
            });

            assert.equal(result.status, 201);
        }

        await addLog(a, "09:00", "10:15", "Connection issue");
        await addLog(a, "10:30", "11:00", "Configuration issue");
        await addLog(b, "11:00", "12:30", "");
        await addLog(c, "13:00", "13:45", "Unexpected error");
        await addLog(deleted, "14:00", "15:00", "Deleted task");

        const removed = await request(
            detail, "DELETE", null, { id: deleted }
        );

        assert.equal(removed.status, 200);

        await t.test("Database metrics accuracy", async () => {
            const result = await getReview();

            assert.equal(result.metrics.planned_count, 5);
            assert.equal(result.metrics.completed_count, 2);
            assert.equal(result.metrics.pending_count, 3);
            assert.equal(result.metrics.overdue_count, 1);
            assert.equal(result.metrics.blocker_count, 2);

            assert.equal(result.metrics.estimated_minutes, 300);
            assert.equal(result.metrics.actual_minutes, 240);
            assert.equal(result.metrics.difference_minutes, -60);
            assert.equal(result.metrics.completion_rate, 40);
        });

        await t.test("Evidence matches database records", async () => {
            const result = await getReview();

            assert.deepEqual(
                result.evidence.overdue_count.map(t => t.id),
                [c]
            );

            assert.equal(
                result.evidence.actual_minutes.length,
                4
            );

            assert.equal(
                result.evidence.blocker_count.tasks.length,
                2
            );

            assert.equal(
                result.evidence.blocker_count.executions.length,
                3
            );

            assert.ok(
                !result.evidence.planned_count.some(
                    t => t.id === deleted
                )
            );
        });

        await t.test("Duplicate completion does not inflate review", async () => {
            const before = await getReview();

            const results = await Promise.all(
                Array.from({ length: 5 }, () => complete(a))
            );

            for (const result of results) {
                assert.equal(result.status, 200);
                assert.equal(result.body.data.duplicate, true);
            }

            const after = await getReview();

            assert.deepEqual(after.metrics, before.metrics);

            const events = await sql`
                SELECT COUNT(*)::int AS count
                FROM completion_events
                WHERE task_id = ${a}
            `;

            assert.equal(events[0].count, 1);
        });

        await t.test("Reopen reflected in review", async () => {
            const result = await request(
                detail,
                "PATCH",
                { action: "reopen" },
                { id: a }
            );

            assert.equal(result.status, 200);

            const review = await getReview();

            assert.equal(review.metrics.completed_count, 1);
            assert.equal(review.metrics.pending_count, 4);
            assert.equal(review.metrics.overdue_count, 2);
            assert.equal(review.metrics.completion_rate, 20);
            assert.equal(review.metrics.actual_minutes, 240);
        });

        await t.test("Unknown plan rejected", async () => {
            const result = await request(
                reviews,
                "GET",
                null,
                { plan_id: randomUUID() }
            );

            assert.equal(result.status, 404);
        });

        await t.test("Invalid plan ID rejected", async () => {
            const result = await request(
                reviews,
                "GET",
                null,
                { plan_id: "invalid" }
            );

            assert.equal(result.status, 400);
        });

    } finally {
        if (planId) {
            await sql.transaction([
                sql`DELETE FROM reviews
                    WHERE plan_id = ${planId}`,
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
