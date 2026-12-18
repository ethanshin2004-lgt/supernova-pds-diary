import "dotenv/config";
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

const tableNames = [
    "plans",
    "plan_revisions",
    "tasks",
    "execution_logs",
    "completion_events",
    "reviews"
];

const columns = await sql`
    SELECT
        table_name,
        column_name,
        data_type,
        udt_name,
        is_nullable,
        column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position
`;

const constraints = await sql`
    SELECT
        c.relname AS table_name,
        con.conname AS constraint_name,
        pg_get_constraintdef(con.oid) AS definition
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
    ORDER BY c.relname, con.conname
`;

const contract = {
    schema: "pds-schema-v2",
    project: "SUPERNOVA PDS Diary",
    version: 2,
    database: {
        engine: "PostgreSQL",
        provider: "Neon",
        persistence: "server"
    },
    dateRules: {
        timezone: "Asia/Seoul",
        calendarDate: "YYYY-MM-DD",
        timestampStorage: "UTC",
        timestampFormat: "ISO 8601",
        durationUnit: "minutes",
        overdueRule: "pending and due_date before today in Asia/Seoul"
    },
    tables: Object.fromEntries(
        tableNames.map(name => [
            name,
            {
                columns: columns
                    .filter(c => c.table_name === name)
                    .map(({ table_name, ...rest }) => rest),
                constraints: constraints
                    .filter(c => c.table_name === name)
                    .map(({ table_name, ...rest }) => rest)
            }
        ])
    ),
    relationships: [
        { from: "plan_revisions.plan_id", to: "plans.id", type: "many-to-one" },
        { from: "tasks.plan_id", to: "plans.id", type: "many-to-one" },
        { from: "execution_logs.task_id", to: "tasks.id", type: "many-to-one" },
        { from: "completion_events.task_id", to: "tasks.id", type: "many-to-one" },
        { from: "reviews.plan_id", to: "plans.id", type: "many-to-one" },
        { from: "reviews.next_plan_id", to: "plans.id", type: "many-to-one" }
    ],
    businessRules: {
        planHistory: "Preserve original and revised plan snapshots",
        planIdentity: "Keep plan ID unchanged during updates",
        taskDeletion: "Soft delete using deleted_at",
        completion: "One completion event per task and completion cycle",
        idempotency: "Unique idempotency key",
        execution: "Never overwrite original estimated minutes",
        review: {
            planned: "Count non-deleted tasks",
            completed: "Count currently completed non-deleted tasks",
            overdue: "Count pending tasks overdue in Asia/Seoul",
            blocked: "Count distinct tasks with non-empty blocker reasons",
            estimated: "Sum task estimated_minutes",
            actual: "Sum execution actual_minutes",
            difference: "actual minus estimated",
            emptyResult: 0,
            evidence: "Each aggregate links to its source records"
        },
        nextPlan: "Link review improvement to the next plan"
    },
    security: {
        authentication: false,
        publicAccess: true,
        secrets: "Server environment variables only",
        xssProtection: "Render user input as text"
    }
};

for (const name of tableNames) {
    if (contract.tables[name].columns.length === 0) {
        throw new Error(`Missing table: ${name}`);
    }
}

fs.mkdirSync("contracts", { recursive: true });

fs.writeFileSync(
    "contracts/pds-schema-v2.json",
    JSON.stringify(contract, null, 2) + "\n",
    "utf8"
);

console.log("[PASS] Schema contract generated");
console.log("Tables:", tableNames.length);
console.log("Columns:", columns.filter(c => tableNames.includes(c.table_name)).length);
console.log("Relationships:", contract.relationships.length);
console.log("File: contracts/pds-schema-v2.json");
