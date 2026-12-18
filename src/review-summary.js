export function seoulToday(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(now);

    const values = Object.fromEntries(
        parts.map(p => [p.type, p.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

export function createReviewSummary(
    tasks,
    executions,
    today = seoulToday()
) {
    const active = tasks.filter(t => !t.deleted_at);

    const activeIds = new Set(
        active.map(t => t.id)
    );

    const logs = executions.filter(e =>
        activeIds.has(e.task_id)
    );

    const completed = active.filter(
        t => t.status === "completed"
    );

    const pending = active.filter(
        t => t.status === "pending"
    );

    const overdue = pending.filter(t => {
        const due = t.due_date instanceof Date
            ? t.due_date.toISOString().slice(0, 10)
            : String(t.due_date).slice(0, 10);

        return due < today;
    });

    const blockerLogs = logs.filter(e =>
        String(e.blocker_reason ?? "").trim() !== ""
    );

    const blockerIds = new Set(
        blockerLogs.map(e => e.task_id)
    );

    const blocked = active.filter(t =>
        blockerIds.has(t.id)
    );

    const estimated = active.reduce(
        (sum, t) => sum + Number(t.estimated_minutes),
        0
    );

    const actual = logs.reduce(
        (sum, e) => sum + Number(e.actual_minutes),
        0
    );

    return {
        today,
        timezone: "Asia/Seoul",

        metrics: {
            planned_count: active.length,
            completed_count: completed.length,
            pending_count: pending.length,
            overdue_count: overdue.length,
            blocker_count: blocked.length,

            estimated_minutes: estimated,
            actual_minutes: actual,
            difference_minutes: actual - estimated,

            completion_rate: active.length
                ? Math.round(
                    completed.length / active.length * 100
                )
                : 0
        },

        evidence: {
            planned_count: active,
            completed_count: completed,
            pending_count: pending,
            overdue_count: overdue,

            blocker_count: {
                tasks: blocked,
                executions: blockerLogs
            },

            estimated_minutes: active,
            actual_minutes: logs,

            difference_minutes: {
                tasks: active,
                executions: logs
            },

            completion_rate: {
                tasks: active,
                completed
            }
        }
    };
}
