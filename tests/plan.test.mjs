import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getDB } from "../src/db.js";
import plans from "../api/plans.js";
import detail from "../api/plans/[id].js";

async function request(handler, method, body, id) {
    const req = {
        method,
        body,
        query: id ? { id } : {}
    };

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

test("Card 1 - Plan management", async (t) => {
    const sql = getDB();
    const marker = `TEST-${randomUUID()}`;
    let id;
    let originalSnapshot;

    const input = {
        title: marker,
        description: "Automated verification only",
        start_date: "2026-12-17",
        end_date: "2026-12-24",
        priority: "high",
        success_criteria: "Complete all verification tests",
        estimated_minutes: 480,
        improvement: ""
    };

    try {
        const created = await request(plans, "POST", input);

        assert.equal(created.status, 201);
        assert.equal(created.body.ok, true);

        id = created.body.data.id;

        assert.ok(id);

        const initial = await request(detail, "GET", null, id);

        assert.equal(initial.status, 200);
        assert.equal(initial.body.data.history.length, 1);

        originalSnapshot = initial.body.data.history[0].snapshot;

        await t.test("T06-C04 Plan dates", () => {
            assert.equal(originalSnapshot.start_date, input.start_date);
            assert.equal(originalSnapshot.end_date, input.end_date);
        });

        await t.test("T06-C05 Priority", () => {
            assert.equal(originalSnapshot.priority, "high");
        });

        await t.test("T06-C06 Success criteria", () => {
            assert.equal(
                originalSnapshot.success_criteria,
                input.success_criteria
            );
        });

        await t.test("T06-C07 Estimated minutes", () => {
            assert.equal(originalSnapshot.estimated_minutes, 480);
        });

        await t.test("T06-C08 Original plan preserved", async () => {
            const updated = await request(
                detail,
                "PUT",
                {
                    ...input,
                    title: `${marker}-updated`,
                    estimated_minutes: 600,
                    priority: "medium"
                },
                id
            );

            assert.equal(updated.status, 200);
            assert.equal(updated.body.data.id, id);
            assert.equal(updated.body.data.version, 2);
            assert.equal(updated.body.data.estimated_minutes, 600);

            const result = await request(detail, "GET", null, id);

            assert.equal(result.status, 200);
            assert.equal(result.body.data.history.length, 2);

            assert.deepEqual(
                result.body.data.history[0].snapshot,
                originalSnapshot
            );

            assert.equal(
                result.body.data.history[1].snapshot.estimated_minutes,
                600
            );
        });

        await t.test("Invalid input rejected", async () => {
            const result = await request(
                plans,
                "POST",
                { ...input, estimated_minutes: -1 }
            );

            assert.equal(result.status, 400);
        });

        await t.test("Plan list", async () => {
            const result = await request(plans, "GET");

            assert.equal(result.status, 200);
            assert.ok(result.body.data.some(p => p.id === id));
        });

        await t.test("Soft delete", async () => {
            const result = await request(detail, "DELETE", null, id);

            assert.equal(result.status, 200);
            assert.equal(result.body.data.deleted, true);

            const deleted = await request(detail, "GET", null, id);

            assert.equal(deleted.status, 404);

            const rows = await sql`
                SELECT deleted_at FROM plans WHERE id = ${id}
            `;

            assert.equal(rows.length, 1);
            assert.ok(rows[0].deleted_at);
        });

    } finally {
        if (id) {
            await sql.transaction([
                sql`DELETE FROM plan_revisions WHERE plan_id = ${id}`,
                sql`DELETE FROM plans WHERE id = ${id}`
            ]);

            console.log("[CLEANUP] Test data removed");
        }
    }
});
