import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { getDB } from "../src/db.js";
import plans from "../api/plans.js";
import saveReview from "../api/review-save.js";
import nextPlan from "../api/next-plan.js";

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

test("Card 4 - Next plan integration", async (t) => {
    const sql = getDB();
    const marker = `TEST-${randomUUID()}`;

    let planId;
    let reviewId;
    let nextPlanId;

    const improvement =
        "Reserve more time for integration tests";

    try {
        const original = await request(plans, "POST", {
            title: marker,
            start_date: "2026-12-17",
            end_date: "2026-12-24",
            priority: "high",
            success_criteria: "Complete backend verification",
            estimated_minutes: 300
        });

        assert.equal(original.status, 201);
        planId = original.body.data.id;

        const saved = await request(saveReview, "POST", {
            plan_id: planId,
            period_start: "2026-12-17",
            period_end: "2026-12-24",
            reflection: "Backend verification completed",
            improvement
        });

        assert.equal(saved.status, 201);
        reviewId = saved.body.data.id;

        const input = {
            review_id: reviewId,
            title: `${marker}-next`,
            description: "Frontend development",
            start_date: "2026-12-25",
            end_date: "2026-12-31",
            priority: "medium",
            success_criteria: "Complete frontend verification",
            estimated_minutes: 480,
            improvement: "Untrusted replacement"
        };

        await t.test("Invalid next plan rejected", async () => {
            const result = await request(
                nextPlan, "POST",
                { ...input, estimated_minutes: -1 }
            );

            assert.equal(result.status, 400);
        });

        await t.test("Unknown review rejected", async () => {
            const result = await request(
                nextPlan, "POST",
                { ...input, review_id: randomUUID() }
            );

            assert.equal(result.status, 404);
        });

        await t.test("Concurrent next plan creation", async () => {
            const results = await Promise.all(
                Array.from({ length: 5 }, () =>
                    request(nextPlan, "POST", input)
                )
            );

            const created = results.filter(
                r => r.status === 201
            );

            const rejected = results.filter(
                r => r.status === 409
            );

            assert.equal(created.length, 1);
            assert.equal(rejected.length, 4);

            nextPlanId = created[0].body.data.id;

            assert.ok(nextPlanId);
            assert.notEqual(nextPlanId, planId);

            assert.equal(
                created[0].body.data.improvement,
                improvement
            );
        });

        await t.test("Improvement automatically inherited", async () => {
            const rows = await sql`
                SELECT *
                FROM plans
                WHERE id = ${nextPlanId}
            `;

            assert.equal(rows.length, 1);
            assert.equal(rows[0].improvement, improvement);
            assert.equal(rows[0].estimated_minutes, 480);
            assert.equal(rows[0].priority, "medium");
        });

        await t.test("Review linked to next plan", async () => {
            const rows = await sql`
                SELECT *
                FROM reviews
                WHERE id = ${reviewId}
            `;

            assert.equal(rows[0].plan_id, planId);
            assert.equal(rows[0].next_plan_id, nextPlanId);
            assert.equal(rows[0].improvement, improvement);
        });

        await t.test("Original plan unchanged", async () => {
            const rows = await sql`
                SELECT *
                FROM plans
                WHERE id = ${planId}
            `;

            assert.deepEqual(rows[0], original.body.data);
        });

        await t.test("Next plan initial revision preserved", async () => {
            const rows = await sql`
                SELECT *
                FROM plan_revisions
                WHERE plan_id = ${nextPlanId}
            `;

            assert.equal(rows.length, 1);
            assert.equal(rows[0].version, 1);

            assert.equal(
                rows[0].snapshot.improvement,
                improvement
            );
        });

        await t.test("Duplicate request rejected", async () => {
            const result = await request(
                nextPlan, "POST", input
            );

            assert.equal(result.status, 409);
        });

        await t.test("Exactly one next plan exists", async () => {
            const rows = await sql`
                SELECT COUNT(*)::int AS count
                FROM plans
                WHERE title = ${`${marker}-next`}
            `;

            assert.equal(rows[0].count, 1);
        });

        await t.test("Unsupported method rejected", async () => {
            const result = await request(
                nextPlan, "GET", null
            );

            assert.equal(result.status, 405);
        });

    } finally {
        if (planId) {
            await sql.transaction([
                sql`DELETE FROM reviews
                    WHERE plan_id = ${planId}`,

                sql`DELETE FROM plan_revisions
                    WHERE plan_id IN (
                        SELECT id FROM plans
                        WHERE id = ${planId}
                           OR title = ${`${marker}-next`}
                    )`,

                sql`DELETE FROM plans
                    WHERE title = ${`${marker}-next`}`,

                sql`DELETE FROM plans
                    WHERE id = ${planId}`
            ]);

            console.log("[CLEANUP] Test data removed");
        }
    }
});
