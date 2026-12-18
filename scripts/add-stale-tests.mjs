import fs from "node:fs";

const path = "tests/task.test.mjs";
let source = fs.readFileSync(path, "utf8");

const marker = 'await t.test("Complete again", async () => {';

if (!source.includes(marker)) {
    throw new Error("Test insertion point not found");
}

const added = `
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
                \`SELECT status, completion_cycle
                  FROM tasks WHERE id = \${taskId}\`;

            assert.equal(rows[0].status, "pending");
            assert.equal(rows[0].completion_cycle, 2);

            const events = await sql
                \`SELECT COUNT(*)::int AS count
                  FROM completion_events
                  WHERE task_id = \${taskId}\`;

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

        `;

source = source.replace(marker, added + marker);

fs.writeFileSync(path, source, "utf8");

console.log("[PASS] Stale request tests added");
