import test from "node:test";
import assert from "node:assert/strict";
import { buildExportData } from "../public/js/export.js";

const client = {
    async getPlans() {
        return [{ id: "p1" }, { id: "p2" }];
    },

    async getPlan(id) {
        return {
            plan: { id },
            history: [{ plan_id: id, version: 1 }]
        };
    },

    async getTasks(id) {
        return id === "p1"
            ? [{ id: "t1", plan_id: id }]
            : [];
    },

    async getExecutions(id) {
        return [{ id: "e1", task_id: id }];
    },

    async getReview(id) {
        return {
            today: "2026-12-18",
            timezone: "Asia/Seoul",
            metrics: { planned_count: id === "p1" ? 1 : 0 },
            reviews: id === "p1"
                ? [{
                    id: "r1",
                    plan_id: id,
                    next_plan_id: "p2"
                }]
                : []
        };
    }
};

test("Export schema and metadata", async () => {
    const data = await buildExportData(client);
    assert.equal(data.schema_version, 1);
    assert.equal(data.timezone, "Asia/Seoul");
    assert.ok(Number.isFinite(Date.parse(data.exported_at)));
});

test("Export all plans and revisions", async () => {
    const data = await buildExportData(client);
    assert.equal(data.plans.length, 2);
    assert.equal(data.plan_revisions.length, 2);
});

test("Export tasks and execution logs", async () => {
    const data = await buildExportData(client);
    assert.equal(data.tasks.length, 1);
    assert.equal(data.execution_logs.length, 1);
    assert.equal(data.execution_logs[0].task_id, data.tasks[0].id);
});

test("Preserve review and next plan links", async () => {
    const data = await buildExportData(client);
    assert.equal(data.reviews.length, 1);
    assert.equal(data.reviews[0].next_plan_id, "p2");
    assert.equal(data.review_summaries.length, 2);
});

test("Export empty database", async () => {
    const data = await buildExportData({
        async getPlans() { return []; }
    });

    for (const key of [
        "plans", "plan_revisions", "tasks",
        "execution_logs", "reviews", "review_summaries"
    ]) {
        assert.deepEqual(data[key], []);
    }
});

test("Export valid JSON", async () => {
    const data = await buildExportData(client);
    assert.deepEqual(JSON.parse(JSON.stringify(data)), data);
});

test("Propagate API failures", async () => {
    await assert.rejects(
        buildExportData({
            async getPlans() {
                throw new Error("API unavailable");
            }
        }),
        /API unavailable/
    );
});