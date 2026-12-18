import { api } from "./api.js";
import { downloadExport } from "./export.js";
import { renderPlan, openPlanForm } from "./plan.js";
import { renderTasks } from "./tasks.js";
import { renderExecution } from "./execution.js";
import { renderReview } from "./review.js";

import {
    $,
    el,
    clear,
    toast,
    todayKST,
    emptyState
} from "./ui.js";

let currentPlanId = "";
let refreshVersion = 0;

function switchTab(name) {
    for (const button of document.querySelectorAll(".tab")) {
        const active = button.dataset.tab === name;

        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
    }

    for (const tab of ["plan", "do", "see"]) {
        $(`panel-${tab}`).hidden = tab !== name;
    }
}

async function checkHealth() {
    const status = $("db-status");

    try {
        const data = await api.health();

        if (data.database !== "connected") {
            throw new Error("Database unavailable");
        }

        status.textContent = "DB CONNECTED";
        status.className = "status connected";

    } catch {
        status.textContent = "DB CONNECTION ERROR";
        status.className = "status error";
    }
}

async function refresh(preferredId = currentPlanId) {
    const version = ++refreshVersion;
    const selector = $("plan-select");

    selector.disabled = true;
    $("new-plan-btn").disabled = true;

    try {
        const plans = await api.getPlans();

        if (version !== refreshVersion) return;

        clear(selector);

        const placeholder = el("option", "계획을 선택하세요");
        placeholder.value = "";
        selector.append(placeholder);

        for (const plan of plans) {
            const option = el("option", plan.title);
            option.value = plan.id;
            selector.append(option);
        }

        currentPlanId = plans.some(p => p.id === preferredId)
            ? preferredId
            : plans[0]?.id ?? "";

        selector.value = currentPlanId;

        let detail = null;

        if (currentPlanId) {
            detail = await api.getPlan(currentPlanId);
        }

        if (version !== refreshVersion) return;

        renderPlan(detail, refresh);

        await Promise.all([
            renderTasks(currentPlanId, refresh),
            renderExecution(currentPlanId, refresh),
            renderReview(currentPlanId, refresh)
        ]);

    } catch (error) {
        if (version !== refreshVersion) return;

        emptyState(
            $("plan-detail"),
            "계획 정보를 불러오지 못했습니다."
        );

        toast(error.message, true);

    } finally {
        if (version === refreshVersion) {
            selector.disabled = false;
            $("new-plan-btn").disabled = false;
        }
    }
}

function initialize() {
    $("current-date").textContent = `${todayKST()} KST`;

    for (const button of document.querySelectorAll(".tab")) {
        button.onclick = () => switchTab(button.dataset.tab);
    }

    $("plan-select").onchange = event => {
        refresh(event.target.value);
    };

    $("new-plan-btn").onclick = () => {
        openPlanForm(null, refresh);
    };

    $("export-btn").disabled = false;

    $("export-btn").onclick = async () => {
        const button = $("export-btn");
        const originalText = button.textContent;

        button.disabled = true;
        button.textContent = "내보내는 중...";

        try {
            const data = await downloadExport();

            toast(`JSON 내보내기 완료 (${data.plans.length}개 계획)`);

        } catch (error) {
            toast(error.message, true);

        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    };

    switchTab("plan");

    checkHealth();
    refresh();
}

initialize();
