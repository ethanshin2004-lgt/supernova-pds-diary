import { api } from "./api.js";

import {
    $,
    el,
    clear,
    toast,
    todayKST,
    emptyState,
    priorityLabel
} from "./ui.js";

let filters = {
    q: "",
    status: "all",
    priority: "all",
    tag: "",
    sort: "due_date",
    order: "asc"
};

let requestVersion = 0;

function selectField(options, value) {
    const select = el("select");

    for (const [key, label] of options) {
        const option = el("option", label);
        option.value = key;
        select.append(option);
    }

    select.value = value;

    return select;
}

export async function renderTasks(planId, refresh) {
    const controls = $("task-controls");
    const list = $("task-list");

    clear(controls);
    clear(list);

    if (!planId) {
        requestVersion++;
        emptyState(list, "먼저 계획을 생성하세요.");
        return;
    }

    const toolbar = el("div", "", "card");
    const heading = el("h3", "TASK MANAGEMENT");
    const grid = el("div", "", "form-grid");

    const search = el("input");
    search.type = "search";
    search.placeholder = "제목, 설명, 태그 검색";
    search.value = filters.q;

    const tag = el("input");
    tag.placeholder = "태그 필터";
    tag.value = filters.tag;

    const status = selectField([
        ["all", "전체 상태"],
        ["pending", "미완료"],
        ["completed", "완료"]
    ], filters.status);

    const priority = selectField([
        ["all", "전체 우선순위"],
        ["high", "높음"],
        ["medium", "보통"],
        ["low", "낮음"]
    ], filters.priority);

    const sort = selectField([
        ["due_date", "마감일"],
        ["priority", "우선순위"],
        ["created_at", "생성일"],
        ["estimated_minutes", "예상 시간"],
        ["title", "제목"]
    ], filters.sort);

    const order = selectField([
        ["asc", "오름차순"],
        ["desc", "내림차순"]
    ], filters.order);

    function addControl(label, input) {
        const wrapper = el("div");
        const caption = el("label", label);

        caption.append(input);
        wrapper.append(caption);
        grid.append(wrapper);
    }

    addControl("검색", search);
    addControl("태그", tag);
    addControl("상태", status);
    addControl("우선순위", priority);
    addControl("정렬 기준", sort);
    addControl("정렬 방향", order);

    const actions = el("div", "", "actions");

    const add = el("button", "+ 새 할 일", "primary");

    add.onclick = () => {
        openTaskForm(planId, null, refresh);
    };

    const apply = el("button", "검색 및 필터 적용");

    const reset = el("button", "초기화");

    const sortInfo = el("p");

    async function load() {
        const version = ++requestVersion;

        sortInfo.textContent =
            `정렬: ${sort.selectedOptions[0].textContent} / ` +
            order.selectedOptions[0].textContent +
            " / 동률일 경우 ID 오름차순";

        try {
            const tasks = await api.getTasks(planId, filters);

            if (version !== requestVersion) return;

            renderTaskList(tasks, planId, refresh);
        } catch (error) {
            if (version !== requestVersion) return;

            emptyState(list, "할 일을 불러오지 못했습니다.");
            toast(error.message, true);
        }
    }

    apply.onclick = () => {
        filters = {
            q: search.value.trim(),
            tag: tag.value.trim(),
            status: status.value,
            priority: priority.value,
            sort: sort.value,
            order: order.value
        };

        load();
    };

    reset.onclick = () => {
        filters = {
            q: "",
            status: "all",
            priority: "all",
            tag: "",
            sort: "due_date",
            order: "asc"
        };

        renderTasks(planId, refresh);
    };

    actions.append(add, apply, reset);
    toolbar.append(heading, grid, actions, sortInfo);
    controls.append(toolbar);

    await load();
}

function renderTaskList(tasks, planId, refresh) {
    const list = $("task-list");

    clear(list);

    if (!tasks.length) {
        emptyState(list, "조건에 해당하는 할 일이 없습니다.");
        return;
    }

    list.append(el("p", `검색 결과: ${tasks.length}건`));

    for (const task of tasks) {
        const card = el("article", "", "card");

        const completed = task.status === "completed";

        const overdue =
            !completed && task.due_date < todayKST();

        card.append(
            el("h3", task.title),
            el(
                "span",
                completed ? "완료" : overdue ? "기한 초과" : "미완료",
                completed ? "badge completed" :
                overdue ? "badge high" : "badge"
            ),
            el("p", task.description || "설명 없음"),
            el("p", `마감일: ${task.due_date}`),
            el("p", `우선순위: ${priorityLabel(task.priority)}`),
            el("p", `예상 소요 시간: ${task.estimated_minutes}분`),
            el("p", `태그: ${(task.tags ?? []).join(", ") || "-"}`)
        );

        const actions = el("div", "", "actions");

        const toggle = el(
            "button",
            completed ? "다시 열기" : "완료 처리",
            "primary"
        );

        toggle.onclick = async () => {
            toggle.disabled = true;

            try {
                if (completed) {
                    await api.reopenTask(task.id);
                    toast("할 일을 다시 열었습니다.");
                } else {
                    const result = await api.completeTask(
                        task.id,
                        task.completion_cycle
                    );

                    toast(
                        result.duplicate
                            ? "이미 완료된 할 일입니다."
                            : "할 일이 완료되었습니다."
                    );
                }

                await refresh(planId);

            } catch (error) {
                toast(error.message, true);
            } finally {
                toggle.disabled = false;
            }
        };

        const edit = el("button", "수정");

        edit.onclick = () => {
            openTaskForm(planId, task, refresh);
        };

        const remove = el("button", "삭제", "danger");

        remove.onclick = async () => {
            if (!confirm("이 할 일을 삭제하시겠습니까?")) {
                return;
            }

            remove.disabled = true;

            try {
                await api.deleteTask(task.id);
                toast("할 일이 삭제되었습니다.");
                await refresh(planId);
            } catch (error) {
                toast(error.message, true);
            } finally {
                remove.disabled = false;
            }
        };

        actions.append(toggle, edit, remove);
        card.append(actions);
        list.append(card);
    }
}

export function openTaskForm(planId, task, refresh) {
    const modal = $("modal");
    const content = $("modal-content");

    clear(content);

    content.append(
        el("h2", task ? "할 일 수정" : "새 할 일 생성")
    );

    const form = el("form", "", "form-grid");

    function field(name, label, type, value, required = true) {
        const wrapper = el("div");
        const caption = el("label", label);

        const input = el(
            type === "textarea" ? "textarea" : "input"
        );

        input.id = `task-field-${name}`;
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
    }

    field("title", "할 일 제목", "text", task?.title);

    field(
        "description",
        "설명",
        "textarea",
        task?.description,
        false
    );

    field(
        "due_date",
        "마감일",
        "date",
        task?.due_date ?? todayKST()
    );

    field(
        "estimated_minutes",
        "예상 소요 시간 (분)",
        "number",
        task?.estimated_minutes ?? 30
    );

    field(
        "tags",
        "태그 (쉼표로 구분)",
        "text",
        (task?.tags ?? []).join(", "),
        false
    );

    const priorityWrapper = el("div");
    const priorityLabelNode = el("label", "우선순위");

    const priority = selectField([
        ["high", "높음"],
        ["medium", "보통"],
        ["low", "낮음"]
    ], task?.priority ?? "medium");

    priority.name = "priority";
    priority.id = "task-field-priority";
    priorityLabelNode.htmlFor = priority.id;

    priorityWrapper.append(priorityLabelNode, priority);
    form.append(priorityWrapper);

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

        body.plan_id = planId;
        body.estimated_minutes = Number(body.estimated_minutes);

        body.tags = [...new Set(
            body.tags.split(",")
                .map(tag => tag.trim())
                .filter(Boolean)
        )];

        submit.disabled = true;

        try {
            if (task) {
                await api.updateTask(task.id, body);
            } else {
                await api.createTask(body);
            }

            modal.close();
            toast("할 일이 저장되었습니다.");

            await refresh(planId);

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
