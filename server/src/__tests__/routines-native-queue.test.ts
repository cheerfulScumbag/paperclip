import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { agents, companies, createDb, heartbeatRuns, projects } from "@paperclipai/db";
import { closeRegisteredClients } from "@paperclipai/db/client";
import { resolveExternalTestDatabaseUrl } from "./helpers/external-test-database.js";
import { getEmbeddedPostgresTestSupport, startEmbeddedPostgresTestDatabase } from "./helpers/embedded-postgres.js";
import { heartbeatService } from "../services/heartbeat.js";
import { issueService } from "../services/issues.js";
import { routineService } from "../services/routines.js";

const externalUrl = resolveExternalTestDatabaseUrl("PAPERCLIP_ROUTINES_NATIVE_QUEUE_TEST_DATABASE_URL");
const support = externalUrl ? { supported: true } : await getEmbeddedPostgresTestSupport();
const describePostgres = support.supported ? describe : describe.skip;

describePostgres("parented routine native queue regression", () => {
  let db: ReturnType<typeof createDb>;
  let url: string;
  let temporary: Awaited<ReturnType<typeof startEmbeddedPostgresTestDatabase>> | undefined;

  beforeAll(async () => {
    temporary = externalUrl ? undefined : await startEmbeddedPostgresTestDatabase("paperclip-routine-native-queue-");
    url = externalUrl ?? temporary!.connectionString;
    db = createDb(url);
  }, 120_000);

  afterAll(async () => {
    if (db) await heartbeatService(db).drainActiveRunExecutions();
    if (url) await closeRegisteredClients(url, { scope: "database" });
    await temporary?.cleanup();
  });

  it("queues an agent-authored parented routine through the real heartbeat service", async () => {
    const companyId = randomUUID();
    const agentId = randomUUID();
    const projectId = randomUUID();
    await db.insert(companies).values({
      id: companyId, name: "Synthetic routine regression", issuePrefix: `T${companyId.slice(0, 7)}`,
      defaultResponsibleUserId: randomUUID(), requireBoardApprovalForNewAgents: false,
    });
    await db.insert(agents).values({
      id: agentId, companyId, name: "Synthetic worker", status: "active", adapterType: "process",
      adapterConfig: { command: "/bin/true" }, runtimeConfig: {}, permissions: {},
    });
    await db.insert(projects).values({ id: projectId, companyId, name: "Synthetic project", status: "in_progress" });
    const parent = await issueService(db).create(companyId, {
      title: "Synthetic routine parent", status: "todo", assigneeAgentId: agentId, projectId,
    });
    const service = routineService(db);
    const routine = await service.create(companyId, {
      projectId, parentIssueId: parent.id, title: "Synthetic parented routine", description: "No inference or business action",
      assigneeAgentId: agentId, priority: "medium", status: "active", concurrencyPolicy: "coalesce_if_active",
      catchUpPolicy: "skip_missed", variables: [],
    }, { agentId });

    const run = await service.runRoutine(routine.id, { source: "api" }, {});
    expect(run.status, run.failureReason ?? undefined).toBe("issue_created");
    expect(run.linkedIssueId).toBeTruthy();
    const queued = await db.select().from(heartbeatRuns).where(eq(heartbeatRuns.companyId, companyId));
    expect(queued.some(candidate => candidate.contextSnapshot?.issueId === run.linkedIssueId)).toBe(true);
  }, 15_000);
});
