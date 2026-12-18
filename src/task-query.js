import {
    validateText,
    ValidationError
} from "./validation.js";

export function filterTasks(tasks, query = {}) {
    const search = validateText(
        query.q ?? "", "search", 200, false
    ).toLowerCase();

    const status = query.status ?? "all";
    const priority = query.priority ?? "all";
    const tag = validateText(
        query.tag ?? "", "tag", 50, false
    ).toLowerCase();

    const sort = query.sort ?? "due_date";
    const order = query.order ?? "asc";

    if (!["all", "pending", "completed"].includes(status)) {
        throw new ValidationError("Invalid status filter");
    }

    if (!["all", "high", "medium", "low"].includes(priority)) {
        throw new ValidationError("Invalid priority filter");
    }

    if (![
        "due_date",
        "priority",
        "created_at",
        "estimated_minutes",
        "title"
    ].includes(sort)) {
        throw new ValidationError("Invalid sort field");
    }

    if (!["asc", "desc"].includes(order)) {
        throw new ValidationError("Invalid sort order");
    }

    const ranks = {
        high: 1,
        medium: 2,
        low: 3
    };

    const filtered = tasks.filter(task => {
        const tags = task.tags ?? [];

        const searchable = [
            task.title,
            task.description,
            ...tags
        ].join(" ").toLowerCase();

        return (
            (!search || searchable.includes(search)) &&
            (status === "all" || task.status === status) &&
            (priority === "all" || task.priority === priority) &&
            (!tag || tags.some(t => t.toLowerCase() === tag))
        );
    });

    function compare(a, b) {
        if (a < b) return -1;
        if (a > b) return 1;
        return 0;
    }

    function sortValue(task) {
        if (sort === "priority") {
            return ranks[task.priority];
        }

        if (sort === "estimated_minutes") {
            return Number(task.estimated_minutes);
        }

        if (sort === "due_date" || sort === "created_at") {
            return new Date(task[sort]).getTime();
        }

        return String(task[sort] ?? "").toLowerCase();
    }

    filtered.sort((a, b) => {
        const result = compare(sortValue(a), sortValue(b));

        if (result !== 0) {
            return order === "asc" ? result : -result;
        }

        return compare(a.id, b.id);
    });

    return filtered;
}
