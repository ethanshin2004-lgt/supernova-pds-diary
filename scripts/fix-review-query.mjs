import fs from "node:fs";

const path = "api/reviews.js";
let source = fs.readFileSync(path, "utf8");

const pattern = /tasks\.\*,\s*to_char\(due_date, 'YYYY-MM-DD'\) AS due_date/;

if (!pattern.test(source)) {
    throw new Error("Expected query not found");
}

source = source.replace(
    pattern,
    `tasks.id,
                        tasks.plan_id,
                        tasks.title,
                        tasks.description,
                        to_char(tasks.due_date, 'YYYY-MM-DD') AS due_date,
                        tasks.priority,
                        tasks.tags,
                        tasks.estimated_minutes,
                        tasks.status,
                        tasks.completion_cycle,
                        tasks.completed_at,
                        tasks.created_at,
                        tasks.updated_at,
                        tasks.deleted_at`
);

fs.writeFileSync(path, source, "utf8");

console.log("[PASS] Duplicate date column removed");
