import { api } from "./api.js";

import {
    $,
    el,
    clear,
    toast,
    todayKST,
    emptyState,
    priorityLabel,
    formatTimestamp
} from "./ui.js";

export function renderPlan(detail, refresh) {
    const container = $("plan-detail");

    clear(container);

    if (!detail) {
        emptyState(
            container,
            "계획을 선택하거나 새 계획을 생성하세요."
        );
        return;
    }

    const { plan, history } = detail;
    const card = el("article", "", "card");

    card.append(
        el("h3", plan.title),
        el("p", plan.description || "설명 없음"),
        el("p", `기간: ${plan.start_date} ~ ${plan.end_date}`),
        el("p", `우선순위: ${priorityLabel(plan.priority)}`),
        el("p", `성공 기준: ${plan.success_criteria}`),
        el("p", `예상 소요 시간: ${plan.estimated_minutes}분`),
        el("p", `현재 버전: v${plan.version}`)
    );

    if (plan.improvement) {
        card.append(
            el("p", `이전 회고 개선점: ${plan.improvement}`)
        );
    }

    const actions = el("div", "", "actions");

    const edit = el("button", "계획 수정");
    edit.onclick = () => openPlanForm(plan, refresh);

    const remove = el("button", "계획 삭제", "danger");

    remove.onclick = async () => {
        if (!confirm("선택한 계획을 삭제하시겠습니까?")) {
            return;
        }

        remove.disabled = true;

        try {
            await api.deletePlan(plan.id);
            toast("계획이 삭제되었습니다.");
            await refresh();
        } catch (error) {
            toast(error.message, true);
        } finally {
            remove.disabled = false;
        }
    };

    actions.append(edit, remove);
    card.append(actions);
    container.append(card);

    const historyCard = el("details", "", "card");

    historyCard.append(
        el("summary", `계획 변경 이력 (${history.length}건)`)
    );

    for (const revision of history) {
        const snapshot = revision.snapshot;
        const item = el("div", "", "card");

        item.append(
            el("h3", `Version ${revision.version}`),
            el("p", `저장 시각: ${formatTimestamp(revision.created_at)}`),
            el("p", `제목: ${snapshot.title}`),
            el("p", `설명: ${snapshot.description || "-"}`),
            el("p", `기간: ${snapshot.start_date} ~ ${snapshot.end_date}`),
            el("p", `우선순위: ${priorityLabel(snapshot.priority)}`),
            el("p", `성공 기준: ${snapshot.success_criteria}`),
            el("p", `예상 시간: ${snapshot.estimated_minutes}분`),
            el("p", `개선점: ${snapshot.improvement || "-"}`)
        );

        historyCard.append(item);
    }

    container.append(historyCard);
}

export function openPlanForm(plan, refresh, review = null) {
    const modal = $("modal");
    const content = $("modal-content");

    clear(content);

    const heading = review
        ? "다음 계획 생성"
        : plan
            ? "계획 수정"
            : "새 계획 생성";

    content.append(el("h2", heading));

    const form = el("form", "", "form-grid");

    function field(name, label, type, value, required = true) {
        const wrapper = el("div");
        const caption = el("label", label);
        const input = el(type === "textarea" ? "textarea" : "input");

        input.id = `plan-field-${name}`;
        caption.htmlFor = input.id;

        if (type !== "textarea") {
            input.type = type;
        }

        input.name = name;
        input.value = value ?? "";
        input.required = required;

        if (type === "number") {
            input.min = "0";
            input.max = "1000000";
            input.step = "1";
        }

        wrapper.append(caption, input);
        form.append(wrapper);

        return input;
    }

    field("title", "계획 제목", "text", plan?.title);
    field("description", "계획 설명", "textarea", plan?.description, false);
    field("start_date", "시작일", "date", plan?.start_date ?? todayKST());
    field("end_date", "종료일", "date", plan?.end_date ?? todayKST());

    const priorityWrapper = el("div");
    const priorityCaption = el("label", "우선순위");
    const priority = el("select");

    priority.id = "plan-field-priority";
    priorityCaption.htmlFor = priority.id;
    priority.name = "priority";

    for (const value of ["high", "medium", "low"]) {
        const option = el("option", priorityLabel(value));
        option.value = value;
        priority.append(option);
    }

    priority.value = plan?.priority ?? "medium";

    priorityWrapper.append(priorityCaption, priority);
    form.append(priorityWrapper);

    field(
        "estimated_minutes",
        "예상 소요 시간 (분)",
        "number",
        plan?.estimated_minutes ?? 60
    );

    field(
        "success_criteria",
        "성공 기준",
        "textarea",
        plan?.success_criteria
    );

    if (review) {
        form.append(
            el(
                "p",
                `자동 반영될 개선점: ${review.improvement}`,
                "full-width"
            )
        );
    }

    const actions = el("div", "", "actions full-width");

    const submit = el("button", "저장", "primary");
    submit.type = "submit";

    const cancel = el("button", "취소");
    cancel.type = "button";
    cancel.onclick = () => modal.close();

    actions.append(submit, cancel);
    form.append(actions);

    form.onsubmit = async event => {
        event.preventDefault();

        const body = Object.fromEntries(new FormData(form));

        body.estimated_minutes = Number(body.estimated_minutes);
        body.improvement = plan?.improvement ?? "";

        if (body.end_date < body.start_date) {
            toast("종료일은 시작일보다 빠를 수 없습니다.", true);
            return;
        }

        submit.disabled = true;

        try {
            let saved;

            if (review) {
                saved = await api.createNextPlan({
                    ...body,
                    review_id: review.id
                });
            } else if (plan) {
                saved = await api.updatePlan(plan.id, body);
            } else {
                saved = await api.createPlan(body);
            }

            modal.close();
            toast("계획이 저장되었습니다.");

            await refresh(saved.id);

        } catch (error) {
            toast(error.message, true);
        } finally {
            submit.disabled = false;
        }
    };

    content.append(form);

    if (!modal.open) {
        modal.showModal();
    }
}
