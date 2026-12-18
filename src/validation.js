export class ValidationError extends Error {
    constructor(message) {
        super(message);
        this.name = "ValidationError";
    }
}

export function validateText(value, field, max = 200, required = true) {
    if (typeof value !== "string") {
        throw new ValidationError(`${field}: invalid text`);
    }

    const text = value.trim();

    if ((required && !text) || text.length > max) {
        throw new ValidationError(`${field}: invalid length`);
    }

    return text;
}

export function validateDate(value, field) {
    if (typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new ValidationError(`${field}: invalid date`);
    }

    const date = new Date(`${value}T00:00:00Z`);

    if (!Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value) {
        throw new ValidationError(`${field}: invalid date`);
    }

    return value;
}

export function validatePriority(value) {
    if (!["high", "medium", "low"].includes(value)) {
        throw new ValidationError("Invalid priority");
    }

    return value;
}

export function validateMinutes(value) {
    if (!Number.isInteger(value) ||
        value < 0 ||
        value > 1000000) {
        throw new ValidationError("Invalid estimated minutes");
    }

    return value;
}

export function validateId(value) {
    if (typeof value !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
        throw new ValidationError("Invalid ID");
    }

    return value;
}

export function validatePlan(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ValidationError("Invalid request body");
    }

    const plan = {
        title: validateText(body.title, "title"),
        description: validateText(body.description ?? "", "description", 5000, false),
        start_date: validateDate(body.start_date, "start_date"),
        end_date: validateDate(body.end_date, "end_date"),
        priority: validatePriority(body.priority),
        success_criteria: validateText(body.success_criteria, "success_criteria", 2000),
        estimated_minutes: validateMinutes(body.estimated_minutes),
        improvement: validateText(body.improvement ?? "", "improvement", 2000, false)
    };

    if (plan.end_date < plan.start_date) {
        throw new ValidationError("End date precedes start date");
    }

    return plan;
}

export function validateTags(value) {
    if (!Array.isArray(value) || value.length > 20) {
        throw new ValidationError("Invalid tags");
    }

    return [...new Set(
        value.map(tag => validateText(tag, "tag", 50))
    )];
}

export function validateTask(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ValidationError("Invalid task body");
    }

    return {
        plan_id: validateId(body.plan_id),
        title: validateText(body.title, "title"),
        description: validateText(
            body.description ?? "",
            "description",
            5000,
            false
        ),
        due_date: validateDate(body.due_date, "due_date"),
        priority: validatePriority(body.priority),
        tags: validateTags(body.tags ?? []),
        estimated_minutes: validateMinutes(body.estimated_minutes)
    };
}

export function validateTimestamp(value, field) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    ) {
        throw new ValidationError(`${field}: invalid timestamp`);
    }

    validateDate(value.slice(0, 10), field);

    const date = new Date(value);

    if (!Number.isFinite(date.getTime())) {
        throw new ValidationError(`${field}: invalid timestamp`);
    }

    return date.toISOString();
}

export function validateExecution(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ValidationError("Invalid execution body");
    }

    const startedAt = validateTimestamp(
        body.started_at, "started_at"
    );

    const endedAt = validateTimestamp(
        body.ended_at, "ended_at"
    );

    const elapsed =
        new Date(endedAt).getTime() -
        new Date(startedAt).getTime();

    if (elapsed < 0) {
        throw new ValidationError("End time precedes start time");
    }

    const actualMinutes = validateMinutes(
        Math.round(elapsed / 60000)
    );

    return {
        task_id: validateId(body.task_id),
        started_at: startedAt,
        ended_at: endedAt,
        actual_minutes: actualMinutes,
        blocker_reason: validateText(
            body.blocker_reason ?? "",
            "blocker_reason",
            2000,
            false
        ),
        notes: validateText(
            body.notes ?? "",
            "notes",
            5000,
            false
        )
    };
}

export function validateReview(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ValidationError("Invalid review body");
    }

    const review = {
        plan_id: validateId(body.plan_id),

        period_start: validateDate(
            body.period_start,
            "period_start"
        ),

        period_end: validateDate(
            body.period_end,
            "period_end"
        ),

        reflection: validateText(
            body.reflection ?? "",
            "reflection",
            5000,
            false
        ),

        improvement: validateText(
            body.improvement,
            "improvement",
            5000
        )
    };

    if (review.period_end < review.period_start) {
        throw new ValidationError(
            "Invalid review period"
        );
    }

    return review;
}
