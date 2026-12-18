import { api } from "./api.js";

export async function buildExportData(client = api) {
    const plans = await client.getPlans();

    const result = {
        schema_version: 1,
        exported_at: new Date().toISOString(),
        timezone: "Asia/Seoul",
        plans: [],
        plan_revisions: [],
        tasks: [],
        execution_logs: [],
        reviews: [],
        review_summaries: []
    };

    for (const plan of plans) {
        const [detail, tasks, review] = await Promise.all([
            client.getPlan(plan.id),
            client.getTasks(plan.id),
            client.getReview(plan.id)
        ]);

        result.plans.push(detail.plan);
        result.plan_revisions.push(...detail.history);
        result.tasks.push(...tasks);
        result.reviews.push(...review.reviews);

        result.review_summaries.push({
            plan_id: plan.id,
            today: review.today,
            timezone: review.timezone,
            metrics: review.metrics
        });

        for (const task of tasks) {
            const executions = await client.getExecutions(task.id);
            result.execution_logs.push(...executions);
        }
    }

    return result;
}

export async function downloadExport() {
    const data = await buildExportData();

    const blob = new Blob(
        [JSON.stringify(data, null, 2)],
        { type: "application/json;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download =
        `supernova-pds-${data.exported_at.slice(0, 10)}.json`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return data;
}