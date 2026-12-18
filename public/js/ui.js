export const $ = id => document.getElementById(id);

export function el(tag, text = "", className = "") {
    const node = document.createElement(tag);

    node.textContent = String(text ?? "");

    if (className) {
        node.className = className;
    }

    return node;
}

export function clear(node) {
    node.replaceChildren();
}

export function emptyState(node, message) {
    clear(node);
    node.append(el("div", message, "empty-state"));
}

let toastTimer;

export function toast(message, isError = false) {
    const node = $("toast");

    node.textContent = String(message);
    node.hidden = false;
    node.style.borderColor = isError
        ? "#f87171"
        : "#34d399";

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        node.hidden = true;
    }, 4000);
}

export function todayKST() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(p => [p.type, p.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

export function formatTimestamp(value) {
    if (!value) return "-";

    const date = new Date(value);

    if (!Number.isFinite(date.getTime())) {
        return "-";
    }

    return new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul",
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}

export function priorityLabel(value) {
    return {
        high: "높음",
        medium: "보통",
        low: "낮음"
    }[value] ?? value;
}
