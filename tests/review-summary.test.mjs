import test from "node:test";
import assert from "node:assert/strict";
import {
    seoulToday,
    createReviewSummary
} from "../src/review-summary.js";

const tasks = [
    {
        id: "t1",
        status: "completed",
        due_date: "2026-12-15",
        estimated_minutes: 60
    },
    {
        id: "t2",
        status: "completed",
        due_date: "2026-12-16",
        estimated_minutes: 90
    },
    {
        id: "t3",
        status: "pending",
        due_date: "2026-12-16",
        estimated_minutes: 30
    },
    {
        id: "t4",
        status: "pending",
        due_date: "2026-12-17",
        estimated_minutes: 60
    },
    {
        id: "t5",
        status: "pending",
        due_date: "2026-12-20",
        estimated_minutes: 60
    },
    {
        id: "deleted",
        status: "completed",
        due_date: "2026-12-15",
        estimated_minutes: 999,
        deleted_at: "2026-12-17T00:00:00Z"
    }
];

const executions = [
    {
        id: "e1",
        task_id: "t1",
        actual_minutes: 75,
        blocker_reason: "Connection issue"
    },
    {
        id: "e2",
        task_id: "t1",
        actual_minutes: 30,
        blocker_reason: "Configuration issue"
    },
    {
        id: "e3",
        task_id: "t2",
        actual_minutes: 90,
        blocker_reason: ""
    },
    {
        id: "e4",
        task_id: "t3",
        actual_minutes: 45,
        blocker_reason: "Unexpected error"
    },
    {
        id: "e5",
        task_id: "deleted",
        actual_minutes: 999,
        blocker_reason: "Deleted task"
    }
];

const summary = createReviewSummary(
    tasks,
    executions,
    "2026-12-17"
);

test("Planned task count", () => {
    assert.equal(summary.metrics.planned_count, 5);
});

test("Completed task count", () => {
    assert.equal(summary.metrics.completed_count, 2);
});

test("Pending task count", () => {
    assert.equal(summary.metrics.pending_count, 3);
});

test("Overdue task count", () => {
    assert.equal(summary.metrics.overdue_count, 1);

    assert.deepEqual(
        summary.evidence.overdue_count.map(t => t.id),
        ["t3"]
    );
});

test("Blockers counted by distinct task", () => {
    assert.equal(summary.metrics.blocker_count, 2);

    assert.equal(
        summary.evidence.blocker_count.executions.length,
        3
    );
});

test("Estimated minutes total", () => {
    assert.equal(summary.metrics.estimated_minutes, 300);
});

test("Actual minutes total", () => {
    assert.equal(summary.metrics.actual_minutes, 240);
});

test("Time difference", () => {
    assert.equal(summary.metrics.difference_minutes, -60);
});

test("Completion rate", () => {
    assert.equal(summary.metrics.completion_rate, 40);
});

test("Deleted tasks excluded", () => {
    assert.ok(
        !summary.evidence.planned_count.some(
            t => t.id === "deleted"
        )
    );

    assert.ok(
        !summary.evidence.actual_minutes.some(
            e => e.task_id === "deleted"
        )
    );
});

test("Evidence matches estimated minutes", () => {
    const total = summary.evidence.estimated_minutes.reduce(
        (sum, t) => sum + t.estimated_minutes,
        0
    );

    assert.equal(total, summary.metrics.estimated_minutes);
});

test("Evidence matches actual minutes", () => {
    const total = summary.evidence.actual_minutes.reduce(
        (sum, e) => sum + e.actual_minutes,
        0
    );

    assert.equal(total, summary.metrics.actual_minutes);
});

test("Empty data returns zero", () => {
    const empty = createReviewSummary([], [], "2026-12-17");

    for (const value of Object.values(empty.metrics)) {
        assert.equal(value, 0);
    }
});

test("Seoul timezone date boundary", () => {
    assert.equal(
        seoulToday(new Date("2026-12-16T14:59:59Z")),
        "2026-12-16"
    );

    assert.equal(
        seoulToday(new Date("2026-12-16T15:00:00Z")),
        "2026-12-17"
    );
});

test("Reopened task decreases completed count", () => {
    const reopened = tasks.map(t =>
        t.id === "t1"
            ? { ...t, status: "pending" }
            : t
    );

    const result = createReviewSummary(
        reopened,
        executions,
        "2026-12-17"
    );

    assert.equal(result.metrics.completed_count, 1);
    assert.equal(result.metrics.pending_count, 4);
});

test("Original records unchanged", () => {
    const before = JSON.stringify({ tasks, executions });

    createReviewSummary(tasks, executions, "2026-12-17");

    assert.equal(
        JSON.stringify({ tasks, executions }),
        before
    );
});
