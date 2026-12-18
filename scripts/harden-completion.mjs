import fs from "node:fs";

const path = "api/tasks/[id].js";
let source = fs.readFileSync(path, "utf8");

function replaceOnce(oldText, newText) {
    if (!source.includes(oldText)) {
        throw new Error("Expected code not found: " + oldText);
    }

    source = source.replace(oldText, newText);
}

source = source.replace(/\r\n/g, "\n");

replaceOnce(
    'if (body?.action === "complete") {',
    `if (body?.action === "complete") {
                if (!Number.isInteger(body.completion_cycle) ||
                    body.completion_cycle < 1) {
                    return failure(
                        res, 400, "INVALID_CYCLE",
                        "Completion cycle required"
                    );
                }

                if (body.completion_cycle !== current.completion_cycle) {
                    return failure(
                        res, 409, "STALE_REQUEST",
                        "Completion cycle changed"
                    );
                }`
);

replaceOnce(
    "AND status = 'pending'",
    "AND status = 'pending'\n                          AND completion_cycle = ${body.completion_cycle}"
);

replaceOnce(
    'if (latest[0].status !== "completed") {',
    `if (latest[0].completion_cycle !== body.completion_cycle) {
                    return failure(
                        res, 409, "STALE_REQUEST",
                        "Completion cycle changed"
                    );
                }

                if (latest[0].status !== "completed") {`
);

const testPath = "tests/task.test.mjs";
let tests = fs.readFileSync(testPath, "utf8");

tests = tests.replace(
    '{ action: "complete" }',
    '{ action: "complete", completion_cycle: 1 }'
);

tests = tests.replace(
    '{ action: "complete" }',
    '{ action: "complete", completion_cycle: 2 }'
);

fs.writeFileSync(path, source, "utf8");
fs.writeFileSync(testPath, tests, "utf8");

console.log("[PASS] Completion cycle protection added");
