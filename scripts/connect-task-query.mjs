import fs from "node:fs";

const path = "api/tasks.js";
let source = fs.readFileSync(path, "utf8")
    .replace(/^\uFEFF/, "");

const importLine =
    'import { filterTasks } from "../src/task-query.js";';

const original = "return success(res, rows);";
const replacement =
    "return success(res, filterTasks(rows, req.query));";

if (!source.includes(importLine)) {
    source = importLine + "\n" + source;
}

if (source.includes(original)) {
    source = source.replace(original, replacement);
} else if (!source.includes(replacement)) {
    throw new Error("Expected code not found");
}

fs.writeFileSync(path, source, "utf8");

console.log("[PASS] Task search and filtering connected");
