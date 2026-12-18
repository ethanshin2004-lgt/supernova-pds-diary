import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { getDB } from "../src/db.js";
import plans from "../api/plans.js";
import reviews from "../api/reviews.js";
import saveReview from "../api/review-save.js";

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

test("Card 4 - Review persistence", async (t) => {
    const sql = getDB();
    const marker = `TEST-${randomUUID()}`;

    let planId;
    let reviewId;

    try {
        const created = await request(plans, "POST", {
            title: marker,
            start_date: "2026-12-17",
            end_date: "2026-12-24",
            priority: "high",
            success_criteria: "Review persistence verification",
            estimated_minutes: 300
        });

        assert.equal(created.status, 201);

        planId = created.body.data.id;

        const input = {
            plan_id: planId,
            period_start: "2026-12-17",
            period_end: "2026-12-24",
            reflection: "Completed backend verification",
            improvement: "Reserve more time for integration tests"
        };

        await t.test("Save review", async () => {
            const result = await request(
                saveReview, "POST", input
            );

            assert.equal(result.status, 201);

            reviewId = result.body.data.id;

            assert.ok(reviewId);
            assert.equal(result.body.data.plan_id, planId);
            assert.equal(result.body.data.next_plan_id, null);
        });

        await t.test("Review persisted in database", async () => {
            const rows = await sql`
                SELECT *
                FROM reviews
                WHERE id = ${reviewId}
            `;

            assert.equal(rows.length, 1);
            assert.equal(rows[0].plan_id, planId);
            assert.equal(rows[0].reflection, input.reflection);
            assert.equal(rows[0].improvement, input.improvement);
        });

        await t.test("Review period preserved", async () => {
            const rows = await sql`
                SELECT
                    to_char(period_start, 'YYYY-MM-DD') AS start,
                    to_char(period_end, 'YYYY-MM-DD') AS end
                FROM reviews
                WHERE id = ${reviewId}
            `;

            assert.equal(rows[0].start, input.period_start);
            assert.equal(rows[0].end, input.period_end);
        });

        await t.test("Saved review returned by API", async () => {
            const result = await request(
                reviews,
                "GET",
                null,
                { plan_id: planId }
            );

            assert.equal(result.status, 200);

            const saved = result.body.data.reviews.find(
                r => r.id === reviewId
            );

            assert.ok(saved);
            assert.equal(saved.reflection, input.reflection);
            assert.equal(saved.improvement, input.improvement);
        });

        await t.test("Empty improvement rejected", async () => {
            const result = await request(
                saveReview,
                "POST",
                { ...input, improvement: "" }
            );

            assert.equal(result.status, 400);
        });

        await t.test("Invalid period rejected", async () => {
            const result = await request(
                saveReview,
                "POST",
                {
                    ...input,
                    period_end: "2026-12-16"
                }
            );

            assert.equal(result.status, 400);
        });

        await t.test("Unknown plan rejected", async () => {
            const result = await request(
                saveReview,
                "POST",
                {
                    ...input,
                    plan_id: randomUUID()
                }
            );

            assert.equal(result.status, 404);
        });

        await t.test("Unsupported method rejected", async () => {
            const result = await request(
                saveReview, "GET", null
            );

            assert.equal(result.status, 405);
        });

        await t.test("Original plan unchanged", async () => {
            const rows = await sql`
                SELECT *
                FROM plans
                WHERE id = ${planId}
            `;

            assert.equal(rows[0].title, marker);
            assert.equal(rows[0].estimated_minutes, 300);
            assert.equal(rows[0].version, 1);
            assert.equal(rows[0].improvement, "");
        });

        await t.test("Rejected requests created no extra reviews", async () => {
            const rows = await sql`
                SELECT COUNT(*)::int AS count
                FROM reviews
                WHERE plan_id = ${planId}
            `;

            assert.equal(rows[0].count, 1);
        });

    } finally {
        if (planId) {
            await sql.transaction([
                sql`DELETE FROM reviews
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
