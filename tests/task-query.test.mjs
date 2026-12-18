import test from "node:test";
import assert from "node:assert/strict";
import { filterTasks } from "../src/task-query.js";

const tasks = [
    {
        id: "003",
        title: "Database setup",
        description: "Configure Neon",
        status: "pending",
        priority: "high",
        tags: ["database", "backend"],
        due_date: "2026-12-20",
        created_at: "2026-12-17T01:00:00Z",
        estimated_minutes: 60
    },
    {
        id: "001",
        title: "Frontend design",
        description: "Build dashboard",
        status: "completed",
        priority: "medium",
        tags: ["frontend", "design"],
        due_date: "2026-12-19",
        created_at: "2026-12-17T02:00:00Z",
        estimated_minutes: 120
    },
    {
        id: "002",
        title: "API verification",
        description: "Test database connection",
        status: "pending",
        priority: "high",
        tags: ["backend", "test"],
        due_date: "2026-12-20",
        created_at: "2026-12-17T03:00:00Z",
        estimated_minutes: 30
    },
    {
        id: "004",
        title: "Documentation",
        description: "Write final report",
        status: "pending",
        priority: "low",
        tags: ["docs"],
        due_date: "2026-12-24",
        created_at: "2026-12-17T04:00:00Z",
        estimated_minutes: 90
    }
];

function ids(rows) {
    return rows.map(row => row.id);
}

test("Search by title", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, { q: "Frontend" })),
        ["001"]
    );
});

test("Search by description", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, { q: "Neon" })),
        ["003"]
    );
});

test("Search by tag", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, { q: "backend" })),
        ["002", "003"]
    );
});

test("Case insensitive search", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, { q: "DATABASE" })),
        ["002", "003"]
    );
});

test("Status filter", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, { status: "completed" })),
        ["001"]
    );
});

test("Priority filter", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, { priority: "high" })),
        ["002", "003"]
    );
});

test("Tag filter", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, { tag: "docs" })),
        ["004"]
    );
});

test("Combined filters", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, {
            q: "database",
            status: "pending",
            priority: "high",
            tag: "backend"
        })),
        ["002", "003"]
    );
});

test("Due date ascending", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, {
            sort: "due_date",
            order: "asc"
        })),
        ["001", "002", "003", "004"]
    );
});

test("Due date descending", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, {
            sort: "due_date",
            order: "desc"
        })),
        ["004", "002", "003", "001"]
    );
});

test("Priority sorting", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, {
            sort: "priority",
            order: "asc"
        })),
        ["002", "003", "001", "004"]
    );
});

test("Estimated minutes sorting", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, {
            sort: "estimated_minutes",
            order: "asc"
        })),
        ["002", "003", "004", "001"]
    );
});

test("Created date sorting", () => {
    assert.deepEqual(
        ids(filterTasks(tasks, {
            sort: "created_at",
            order: "desc"
        })),
        ["004", "002", "001", "003"]
    );
});

test("Deterministic sorting", () => {
    const reversed = [...tasks].reverse();

    assert.deepEqual(
        ids(filterTasks(tasks)),
        ids(filterTasks(reversed))
    );
});

test("Empty search result", () => {
    assert.deepEqual(
        filterTasks(tasks, { q: "not-found" }),
        []
    );
});

test("Invalid filter rejected", () => {
    assert.throws(() =>
        filterTasks(tasks, { status: "invalid" })
    );
});

test("Invalid sort rejected", () => {
    assert.throws(() =>
        filterTasks(tasks, { sort: "invalid" })
    );
});

test("Original data unchanged", () => {
    const before = JSON.stringify(tasks);

    filterTasks(tasks, {
        sort: "estimated_minutes",
        order: "desc"
    });

    assert.equal(JSON.stringify(tasks), before);
});
