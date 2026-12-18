import fs from "node:fs";

const path = "api/reviews.js";
let source = fs.readFileSync(path, "utf8");

const pattern = /SELECT\s+\*\s+FROM tasks\s+WHERE plan_id/;

if (!pattern.test(source)) {
    throw new Error("Task query not found");
}

source = source.replace(
    pattern,
    `SELECT
                        tasks.*,
                        to_char(due_date, 'YYYY-MM-DD') AS due_date
                    FROM tasks
                    WHERE plan_id`
);

fs.writeFileSync(path, source, "utf8");

console.log("[PASS] Review date normalization applied");
