import {
  AUDIT_EXPORT_CAP,
  AUDIT_QUERY_TOO_BROAD,
  AUDIT_EXPORT_MEDIA_TYPE,
  countAuditQuerySchema,
  exportAuditQuerySchema,
  listAuditQuerySchema,
  type AuditEvent,
  type CountAuditQuery,
} from '@odudu/contracts/admin';
import { type Database, type TenantScopedDatabase } from '@odudu/db';
import { type AuditEventCriteria } from '@odudu/domain-audit';
import { coerceLimit, nextPageUrl } from '#/service/cursor';
import { isStatementTimeout } from '#/service/statement-timeout';
import {
  AUDIT_READ_TIMEOUT_MS,
  boundAuditRead,
  countAudit,
  exportAudit,
  listAudit,
  type AuditExportAuditEvent,
} from '#/usecase/audit';
import { COUNT_CAP } from '#/usecase/counts';
import { cursorProblem, problem, queryProblem, sendProblem } from '#/view/problem';
import { adminTx } from '#/view/routes/admin-tx';
import { type AdminPrincipal } from '#/usecase/authenticate-admin';
import { type AdminRouteHandler } from '#/view/routes/router';

export interface AuditRouteDeps {
  readonly database: Database;
  readonly cursorKey: Uint8Array;
  /** Defaults to `AUDIT_READ_TIMEOUT_MS`; a test shortens it. */
  readonly readTimeoutMs?: number;
  readonly audit: (tx: TenantScopedDatabase, event: AuditExportAuditEvent) => Promise<void>;
  readonly callerCapabilities: (
    issuerTenantId: string,
    subjectId: string,
  ) => Promise<ReadonlySet<string>>;
}

async function mayReadNames(deps: AuditRouteDeps, principal: AdminPrincipal): Promise<boolean> {
  const held = await deps.callerCapabilities(principal.issuerTenantId, principal.subjectId);
  return held.has('view-users');
}

const TOO_BROAD = Symbol('audit query too broad');

function timeoutOf(deps: AuditRouteDeps): number {
  return deps.readTimeoutMs ?? AUDIT_READ_TIMEOUT_MS;
}

// The read, under the bound, or `TOO_BROAD` when Postgres stopped it there.
async function boundedRead<T>(
  deps: AuditRouteDeps,
  run: (tx: TenantScopedDatabase) => Promise<T>,
  open: (fn: (tx: TenantScopedDatabase) => Promise<T>) => Promise<T>,
): Promise<T | typeof TOO_BROAD> {
  try {
    return await open(async (tx) => {
      await boundAuditRead(tx, timeoutOf(deps));
      return run(tx);
    });
  } catch (error) {
    if (isStatementTimeout(error)) return TOO_BROAD;
    throw error;
  }
}

function tooBroadProblem(deps: AuditRouteDeps) {
  const seconds = timeoutOf(deps) / 1000;
  return problem(
    400,
    AUDIT_QUERY_TOO_BROAD,
    'Bad Request',
    `these filters could not be searched within ${String(seconds)} seconds; narrow the time range with from and to, or drop a filter`,
  );
}

// What the assistant's token may not read: its own record.
function ownRecordOf(principal: AdminPrincipal): Pick<AuditEventCriteria, 'withoutOwnRecordOf'> {
  return principal.agent?.assistant === true ? { withoutOwnRecordOf: principal.clientDbId } : {};
}

function criteriaOf(query: CountAuditQuery): AuditEventCriteria {
  return {
    ...(query.event_type !== undefined ? { eventType: query.event_type } : {}),
    ...(query.actor_subject_id !== undefined ? { actorSubjectId: query.actor_subject_id } : {}),
    ...(query.resource_type !== undefined ? { resourceType: query.resource_type } : {}),
    ...(query.resource_id !== undefined ? { resourceId: query.resource_id } : {}),
    ...(query.action !== undefined ? { action: query.action } : {}),
    ...(query.outcome !== undefined ? { outcome: query.outcome } : {}),
    ...(query.from !== undefined ? { from: new Date(query.from) } : {}),
    ...(query.to !== undefined ? { to: new Date(query.to) } : {}),
  };
}

export function countAuditHandler(deps: AuditRouteDeps): AdminRouteHandler {
  return async (request, reply, principal, targetTenantId) => {
    const parsed = countAuditQuerySchema.safeParse(request.query);
    if (!parsed.success) return sendProblem(reply, request, queryProblem(parsed.error));
    const counted = await boundedRead(
      deps,
      (tx) => countAudit(tx, { ...criteriaOf(parsed.data), ...ownRecordOf(principal) }, COUNT_CAP),
      (fn) => adminTx(deps.database, request, targetTenantId, fn),
    );
    if (counted === TOO_BROAD) return sendProblem(reply, request, tooBroadProblem(deps));
    return reply.code(200).send(counted);
  };
}

export function exportAuditHandler(deps: AuditRouteDeps): AdminRouteHandler {
  return async (request, reply, principal, targetTenantId) => {
    const parsed = exportAuditQuerySchema.safeParse(request.query);
    if (!parsed.success) return sendProblem(reply, request, queryProblem(parsed.error));
    const revealNames = await mayReadNames(deps, principal);
    const outcome = await boundedRead(
      deps,
      (tx) =>
        exportAudit(
          tx,
          { audit: deps.audit },
          {
            tenantId: targetTenantId,
            revealNames,
            filters: criteriaOf(parsed.data),
            cap: AUDIT_EXPORT_CAP,
            actorSubjectId: principal.subjectId,
            actorTenantId: principal.issuerTenantId,
            actorClientId: principal.clientDbId,
          },
        ),
      (fn) => adminTx(deps.database, request, targetTenantId, fn),
    );
    if (outcome === TOO_BROAD) return sendProblem(reply, request, tooBroadProblem(deps));
    if (outcome.kind === 'too_many') {
      return sendProblem(
        reply,
        request,
        problem(
          413,
          'about:blank#export-too-large',
          'Content Too Large',
          `more than ${String(outcome.cap)} rows match; narrow the export with from, to or another filter`,
        ),
      );
    }
    const body = outcome.items.map((item) => `${JSON.stringify(item)}\n`).join('');
    return reply.code(200).header('content-type', AUDIT_EXPORT_MEDIA_TYPE).send(body);
  };
}

function parseDate(raw: string | undefined): Date | undefined {
  if (raw === undefined) return undefined;
  return new Date(raw);
}

export function listAuditHandler(deps: AuditRouteDeps): AdminRouteHandler {
  return async (request, reply, principal, targetTenantId) => {
    const tenantName = request.params.tenant;
    if (tenantName === undefined) {
      throw new Error('protocol-admin: GET audit route received no :tenant');
    }
    // ADMIN_ROUTES' `querystringSchema` already validated each parameter's
    // shape; the resource_id-requires-resource_type refinement has no JSON
    // Schema form, so it is only enforced here (listSubjectsHandler,
    // #/view/routes/subjects.ts, is the same pattern).
    const parsed = listAuditQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return sendProblem(reply, request, queryProblem(parsed.error));
    }
    const query = parsed.data;
    const limit = coerceLimit(query.limit === undefined ? undefined : String(query.limit));

    const revealNames = await mayReadNames(deps, principal);
    const outcome = await boundedRead(
      deps,
      (tx) =>
        listAudit(tx, {
          revealNames,
          tenantId: targetTenantId,
          limit,
          ...ownRecordOf(principal),
          cursor: query.cursor,
          cursorKey: deps.cursorKey,
          ...(query.event_type !== undefined ? { eventType: query.event_type } : {}),
          ...(query.actor_subject_id !== undefined
            ? { actorSubjectId: query.actor_subject_id }
            : {}),
          ...(query.resource_type !== undefined ? { resourceType: query.resource_type } : {}),
          ...(query.resource_id !== undefined ? { resourceId: query.resource_id } : {}),
          ...(query.action !== undefined ? { action: query.action } : {}),
          ...(query.outcome !== undefined ? { outcome: query.outcome } : {}),
          ...(parseDate(query.from) !== undefined ? { from: parseDate(query.from) } : {}),
          ...(parseDate(query.to) !== undefined ? { to: parseDate(query.to) } : {}),
        }),
      (fn) => adminTx(deps.database, request, targetTenantId, fn),
    );
    if (outcome === TOO_BROAD) return sendProblem(reply, request, tooBroadProblem(deps));
    if (outcome.kind === 'invalid_cursor') {
      return sendProblem(reply, request, cursorProblem());
    }

    const items: AuditEvent[] = [...outcome.items];
    if (outcome.next === null) {
      return reply.code(200).send({ items });
    }

    const nextUrl = nextPageUrl(`/admin/tenants/${tenantName}/audit`, {
      ...query,
      limit,
      cursor: outcome.next,
    });
    reply.header('link', `<${nextUrl}>; rel="next"`);
    return reply.code(200).send({ items, next: outcome.next });
  };
}
