import { api } from "./api.js";

import {
    $,
    el,
    clear,
    toast,
    emptyState,
    formatTimestamp
} from "./ui.js";

let requestVersion = 0;
let selectedTaskId = "";

function nowKST() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const v = Object.fromEntries(
        parts.map(p => [p.type, p.value])
    );

    return `${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}`;
}

function toTimestamp(value) {
    return new Date(`${value}:00+09:00`).toISOString();
}

export async function renderExecution(planId, refresh) {
    const container = $("execution-form");
    const list = $("execution-list");

    const version = ++requestVersion;

    clear(container);
    clear(list);

    if (!planId) {
        emptyState(container, "먼저 계획을 선택하세요.");
        return;
    }

    let tasks;

    try {
        tasks = await api.getTasks(planId);
    } catch (error) {
        if (version !== requestVersion) return;

        emptyState(container, "할 일을 불러오지 못했습니다.");
        toast(error.message, true);
        return;
    }

    if (version !== requestVersion) return;

    if (!tasks.length) {
        emptyState(container, "먼저 PLAN에서 할 일을 생성하세요.");
        return;
    }

    const card = el("article", "", "card");

    card.append(el("h3", "EXECUTION RECORD"));

    const form = el("form", "", "form-grid");

    const taskWrapper = el("div", "", "full-width");
    const taskLabel = el("label", "실행할 할 일");
    const taskSelect = el("select");

    taskSelect.id = "execution-task";
    taskLabel.htmlFor = taskSelect.id;

    for (const task of tasks) {
        const option = el("option", task.title);
        option.value = task.id;
        taskSelect.append(option);
    }

    if (tasks.some(t => t.id === selectedTaskId)) {
        taskSelect.value = selectedTaskId;
    }

    selectedTaskId = taskSelect.value;

    taskWrapper.append(taskLabel, taskSelect);
    form.append(taskWrapper);

    function field(name, label, type, value, required = true) {
        const wrapper = el("div");
        const caption = el("label", label);

        const input = el(
            type === "textarea" ? "textarea" : "input"
        );

        input.id = `execution-${name}`;
        caption.htmlFor = input.id;

        if (type !== "textarea") {
            input.type = type;
        }

        input.name = name;
        input.value = value ?? "";
        input.required = required;

        wrapper.append(caption, input);
        form.append(wrapper);

        return input;
    }

    const started = field(
        "started_at",
        "시작 시각 (KST)",
        "datetime-local",
        nowKST()
    );

    const ended = field(
        "ended_at",
        "종료 시각 (KST)",
        "datetime-local",
        nowKST()
    );

    const actual = el(
        "p",
        "실제 소요 시간: 0분",
        "full-width"
    );

    form.append(actual);

    function calculate() {
        try {
            const minutes = Math.round(
                (
                    new Date(toTimestamp(ended.value)).getTime() -
                    new Date(toTimestamp(started.value)).getTime()
                ) / 60000
            );

            actual.textContent = minutes >= 0
                ? `실제 소요 시간: ${minutes}분`
                : "종료 시각이 시작 시각보다 빠릅니다.";

            return minutes;
        } catch {
            actual.textContent = "시작 및 종료 시각을 입력하세요.";
            return -1;
        }
    }

    started.oninput = calculate;
    ended.oninput = calculate;

    const blocker = field(
        "blocker_reason",
        "장애 요인 (없으면 비워두세요)",
        "textarea",
        "",
        false
    );

    blocker.maxLength = 2000;

    const notes = field(
        "notes",
        "작업 메모",
        "textarea",
        "",
        false
    );

    notes.maxLength = 5000;

    const actions = el("div", "", "actions full-width");

    const submit = el("button", "실행 기록 저장", "primary");
    submit.type = "submit";

    actions.append(submit);
    form.append(actions);

    async function loadRecords() {
        const currentVersion = ++requestVersion;
        const taskId = taskSelect.value;

        selectedTaskId = taskId;

        emptyState(list, "실행 기록을 불러오는 중...");

        try {
            const records = await api.getExecutions(taskId);

            if (currentVersion !== requestVersion) return;

            renderRecords(records);
        } catch (error) {
            if (currentVersion !== requestVersion) return;

            emptyState(list, "실행 기록 조회 실패");
            toast(error.message, true);
        }
    }

    taskSelect.onchange = loadRecords;

    form.onsubmit = async event => {
        event.preventDefault();

        if (submit.disabled) return;

        const minutes = calculate();

        if (minutes < 0) {
            toast("시작 및 종료 시각을 확인하세요.", true);
            return;
        }

        submit.disabled = true;
        taskSelect.disabled = true;

        try {
            await api.createExecution({
                task_id: taskSelect.value,
                started_at: toTimestamp(started.value),
                ended_at: toTimestamp(ended.value),
                blocker_reason: blocker.value.trim(),
                notes: notes.value.trim()
            });

            toast("실행 기록이 저장되었습니다.");

            await refresh(planId);

        } catch (error) {
            toast(error.message, true);
        } finally {
            submit.disabled = false;
            taskSelect.disabled = false;
        }
    };

    card.append(form);
    container.append(card);

    await loadRecords();
}

function renderRecords(records) {
    const list = $("execution-list");

    clear(list);

    list.append(el("h3", "실행 기록 이력"));

    if (!records.length) {
        list.append(
            el("div", "아직 실행 기록이 없습니다.", "empty-state")
        );
        return;
    }

    const total = records.reduce(
        (sum, record) => sum + Number(record.actual_minutes),
        0
    );

    const summary = el("article", "", "card");

    summary.append(
        el("p", `총 실행 기록: ${records.length}건`),
        el("h3", `누적 실제 소요 시간: ${total}분`)
    );

    list.append(summary);

    for (const record of records) {
        const card = el("article", "", "card");

        card.append(
            el("h3", `실행 시간: ${record.actual_minutes}분`),
            el("p", `시작: ${formatTimestamp(record.started_at)}`),
            el("p", `종료: ${formatTimestamp(record.ended_at)}`),
            el("p", `장애 요인: ${record.blocker_reason || "없음"}`),
            el("p", `작업 메모: ${record.notes || "없음"}`),
            el("p", `저장 시각: ${formatTimestamp(record.created_at)}`)
        );

        list.append(card);
    }
}
