async function request(path, options = {}) {
    const config = {
        method: options.method ?? "GET",
        headers: {
            Accept: "application/json"
        },
        cache: "no-store"
    };

    if (options.body !== undefined) {
        config.headers["Content-Type"] = "application/json";
        config.body = JSON.stringify(options.body);
    }

    const response = await fetch(`/api/${path}`, config);

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("서버 응답을 확인할 수 없습니다.");
    }

    if (!response.ok || !result.ok) {
        const error = new Error(
            result.error?.message ?? "요청 처리에 실패했습니다."
        );

        error.status = response.status;
        error.code = result.error?.code;

        throw error;
    }

    return result.data;
}

function query(params = {}) {
    const search = new URLSearchParams();

    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== "") {
            search.set(key, String(value));
        }
    }

    return search.toString();
}

export const api = {
    health() {
        return request("health");
    },

    getPlans() {
        return request("plans");
    },

    getPlan(id) {
        return request(`plans/${encodeURIComponent(id)}`);
    },

    createPlan(body) {
        return request("plans", {
            method: "POST",
            body
        });
    },

    updatePlan(id, body) {
        return request(`plans/${encodeURIComponent(id)}`, {
            method: "PUT",
            body
        });
    },

    deletePlan(id) {
        return request(`plans/${encodeURIComponent(id)}`, {
            method: "DELETE"
        });
    },

    getTasks(planId, filters = {}) {
        return request(
            `tasks?${query({ ...filters, plan_id: planId })}`
        );
    },

    getTask(id) {
        return request(`tasks/${encodeURIComponent(id)}`);
    },

    createTask(body) {
        return request("tasks", {
            method: "POST",
            body
        });
    },

    updateTask(id, body) {
        return request(`tasks/${encodeURIComponent(id)}`, {
            method: "PUT",
            body
        });
    },

    completeTask(id, cycle) {
        return request(`tasks/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: {
                action: "complete",
                completion_cycle: cycle
            }
        });
    },

    reopenTask(id) {
        return request(`tasks/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: {
                action: "reopen"
            }
        });
    },

    deleteTask(id) {
        return request(`tasks/${encodeURIComponent(id)}`, {
            method: "DELETE"
        });
    },

    getExecutions(taskId) {
        return request(
            `executions?${query({ task_id: taskId })}`
        );
    },

    createExecution(body) {
        return request("executions", {
            method: "POST",
            body
        });
    },

    getReview(planId) {
        return request(
            `reviews?${query({ plan_id: planId })}`
        );
    },

    saveReview(body) {
        return request("review-save", {
            method: "POST",
            body
        });
    },

    createNextPlan(body) {
        return request("next-plan", {
            method: "POST",
            body
        });
    }
};
