import { api } from "./api.js";
import { openPlanForm } from "./plan.js";

import {
    $,
    el,
    clear,
    toast,
    emptyState,
    formatTimestamp
} from "./ui.js";

let requestVersion = 0;

const metrics = [
    ["planned_count", "계획된 할 일", "metric-planned", "건"],
    ["completed_count", "완료된 할 일", "metric-completed", "건"],
    ["overdue_count", "기한 초과", "metric-overdue", "건"],
    ["blocker_count", "막힌 작업", "metric-blockers", "건"],
    ["estimated_minutes", "예상 소요 시간", "metric-estimated", "분"],
    ["actual_minutes", "실제 소요 시간", "metric-actual", "분"],
    ["difference_minutes", "시간 차이", "metric-difference", "분"],
    ["completion_rate", "완료율", "metric-rate", "%"]
];

export async function renderReview(planId, refresh) {
    const version = ++requestVersion;

    const summary = $("review-summary");
    const evidence = $("review-evidence");
    const formContainer = $("review-form");
    const list = $("review-list");

    for (const node of [summary, evidence, formContainer, list]) {
        clear(node);
    }

    for (const [, , id, unit] of metrics) {
        $(id).textContent = unit === "건" ? "0" : `0${unit}`;

        const card = $(id).closest(".metric");

        card.onclick = null;
        card.onkeydown = null;
        card.removeAttribute("tabindex");
        card.removeAttribute("role");
        card.classList.remove("clickable");
    }

    if (!planId) {
        emptyState(summary, "먼저 계획을 선택하세요.");
        return;
    }

    let data;

    try {
        data = await api.getReview(planId);
    } catch (error) {
        if (version !== requestVersion) return;

        emptyState(summary, "회고 정보를 불러오지 못했습니다.");
        toast(error.message, true);
        return;
    }

    if (version !== requestVersion) return;

    const card = el("article", "", "card");

    card.append(
        el("h3", "REVIEW ANALYTICS"),
        el("p", `집계 기준일: ${data.today} (KST)`),
        el("p", "집계 항목을 클릭하면 실제 근거 기록을 확인할 수 있습니다.")
    );

    const grid = el("div", "", "form-grid");

    for (const [key, label, id, unit] of metrics) {
        const value = data.metrics[key] ?? 0;

        $(id).textContent =
            unit === "건" ? String(value) : `${value}${unit}`;

        const metricCard = $(id).closest(".metric");

        const show = () => {
            document.querySelector('[data-tab="see"]').click();

            renderEvidence(
                label,
                data.evidence[key],
                value,
                unit
            );
        };

        metricCard.onclick = show;
        metricCard.tabIndex = 0;
        metricCard.setAttribute("role", "button");
        metricCard.classList.add("clickable");

        metricCard.onkeydown = event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                show();
            }
        };

        const button = el(
            "button",
            `${label}: ${value}${unit}`
        );

        button.onclick = show;

        grid.append(button);
    }

    card.append(grid);

    card.append(
        el("p", `미완료 할 일: ${data.metrics.pending_count}건`),
        el("p", "시간 차이 = 실제 소요 시간 - 예상 소요 시간"),
        el("p", "막힌 작업은 장애 요인이 기록된 할 일의 중복 없는 개수입니다.")
    );

    summary.append(card);

    renderReviewForm(data.plan, refresh);
    renderSavedReviews(data.reviews, refresh);
}

function renderEvidence(label, records, value, unit) {
    const container = $("review-evidence");

    clear(container);

    const card = el("article", "", "card");

    card.append(
        el("h3", `${label} - 집계 근거`),
        el("p", `집계 결과: ${value}${unit}`)
    );

    function appendRecords(title, rows) {
        card.append(el("h3", title));

        if (!rows?.length) {
            card.append(
                el("p", "해당 기록 없음", "empty-state")
            );
            return;
        }

        for (const row of rows) {
            const item = el("div", "", "card");

            if (row.task_id) {
                item.append(
                    el("p", `실행 기록 ID: ${row.id}`),
                    el("p", `할 일 ID: ${row.task_id}`),
                    el("p", `시작: ${formatTimestamp(row.started_at)}`),
                    el("p", `종료: ${formatTimestamp(row.ended_at)}`),
                    el("p", `실제 소요 시간: ${row.actual_minutes}분`),
                    el("p", `장애 요인: ${row.blocker_reason || "없음"}`),
                    el("p", `메모: ${row.notes || "없음"}`)
                );
            } else {
                item.append(
                    el("h3", row.title),
                    el("p", `할 일 ID: ${row.id}`),
                    el("p", `마감일: ${row.due_date}`),
                    el("p", `예상 시간: ${row.estimated_minutes}분`),
                    el("p", `상태: ${row.status === "completed" ? "완료" : "미완료"}`)
                );
            }

            card.append(item);
        }
    }

    if (Array.isArray(records)) {
        appendRecords("근거 기록", records);
    } else if (records) {
        if (records.tasks) {
            appendRecords("관련 할 일", records.tasks);
        }

        if (records.executions) {
            appendRecords("관련 실행 기록", records.executions);
        }

        if (records.completed) {
            appendRecords("완료된 할 일", records.completed);
        }
    }

    const close = el("button", "근거 기록 닫기");

    close.onclick = () => clear(container);

    card.append(close);
    container.append(card);

    container.scrollIntoView({
        behavior: "auto",
        block: "start"
    });
}

function renderReviewForm(plan, refresh) {
    const container = $("review-form");
    const card = el("article", "", "card");

    card.append(el("h3", "새 회고 작성"));

    const form = el("form", "", "form-grid");

    function field(name, label, type, value, required = true) {
        const wrapper = el(
            "div",
            "",
            type === "textarea" ? "full-width" : ""
        );

        const caption = el("label", label);

        const input = el(
            type === "textarea" ? "textarea" : "input"
        );

        input.id = `review-${name}`;
        caption.htmlFor = input.id;

        if (type !== "textarea") {
            input.type = type;
        } else {
            input.maxLength = 5000;
        }

        input.name = name;
        input.value = value ?? "";
        input.required = required;

        wrapper.append(caption, input);
        form.append(wrapper);
    }

    field(
        "period_start",
        "회고 시작일",
        "date",
        plan.start_date
    );

    field(
        "period_end",
        "회고 종료일",
        "date",
        plan.end_date
    );

    field(
        "reflection",
        "이번 계획에 대한 회고",
        "textarea",
        "",
        false
    );

    field(
        "improvement",
        "다음 계획에 반영할 개선점",
        "textarea",
        ""
    );

    const actions = el("div", "", "actions full-width");

    const submit = el("button", "회고 저장", "primary");
    submit.type = "submit";

    actions.append(submit);
    form.append(actions);

    form.onsubmit = async event => {
        event.preventDefault();

        if (submit.disabled) return;

        const body = Object.fromEntries(new FormData(form));

        body.plan_id = plan.id;

        if (body.period_end < body.period_start) {
            toast("회고 기간을 확인하세요.", true);
            return;
        }

        submit.disabled = true;

        try {
            await api.saveReview(body);

            toast("회고가 저장되었습니다.");

            await refresh(plan.id);
        } catch (error) {
            toast(error.message, true);
        } finally {
            submit.disabled = false;
        }
    };

    card.append(form);
    container.append(card);
}

function renderSavedReviews(reviews, refresh) {
    const container = $("review-list");

    container.append(el("h3", "저장된 회고"));

    if (!reviews.length) {
        container.append(
            el("div", "저장된 회고가 없습니다.", "empty-state")
        );
        return;
    }

    for (const review of reviews) {
        const card = el("article", "", "card");

        card.append(
            el("h3", `회고 기간: ${review.period_start} ~ ${review.period_end}`),
            el("p", `회고 내용: ${review.reflection || "-"}`),
            el("p", `개선점: ${review.improvement}`),
            el("p", `저장 시각: ${formatTimestamp(review.created_at)}`)
        );

        if (review.next_plan_id) {
            card.append(
                el("span", "다음 계획 반영 완료", "badge completed")
            );

            const open = el("button", "다음 계획 보기");

            open.onclick = () => refresh(review.next_plan_id);

            card.append(open);
        } else {
            const next = el(
                "button",
                "개선점을 반영한 다음 계획 생성",
                "primary"
            );

            next.onclick = () => {
                openPlanForm(null, refresh, review);
            };

            card.append(next);
        }

        container.append(card);
    }
}
