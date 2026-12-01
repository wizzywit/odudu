import { sql, type SQL } from 'drizzle-orm';
import { auditEvents } from '#/schema/audit-events';

const ASSISTANT_ACTIONS = 'assistant.%';

/** What marks a row as the assistant's own, as the database holds it. */
export interface OwnRecordWorld {
  readonly assistantClientIds: ReadonlySet<string>;
  readonly instanceSubjectIds: ReadonlySet<string>;
}

interface OwnRecordRow {
  readonly action: string;
  readonly actorClientId: string | null;
  readonly actorSubjectId: string | null;
  readonly detail: Record<string, unknown>;
}

/**
 * The assistant's own record: what it did as its client or as an agent
 * instance of it, every `assistant.*` action, and the rows that name its
 * client in their detail. `ownRecordExclusion` is the same predicate as SQL.
 */
export function isOwnRecord(row: OwnRecordRow, world: OwnRecordWorld): boolean {
  const named = row.detail.agent_client;
  return (
    row.action.startsWith('assistant.') ||
    (row.actorClientId !== null && world.assistantClientIds.has(row.actorClientId)) ||
    (row.actorSubjectId !== null && world.instanceSubjectIds.has(row.actorSubjectId)) ||
    (typeof named === 'string' && world.assistantClientIds.has(named))
  );
}

/**
 * The condition a read made by the assistant adds to every audit listing and
 * count, ANDed with the person's own filters so none of them can lift it.
 * `clientId` is the client the reading token belongs to, which is another
 * tenant's assistant when a system administrator reads this tenant's trail;
 * the tenant's own built-in assistant client is added to it. Each test is
 * wrapped in `coalesce` because a row with no client or subject would
 * otherwise make the whole `not (...)` null and drop out of the listing.
 */
export function ownRecordExclusion(clientId: string): SQL {
  const clients = sql`array(select id from clients where builtin_assistant union all select ${clientId}::uuid)`;
  return sql`not (
    ${auditEvents.action} like ${ASSISTANT_ACTIONS}
    or coalesce(${auditEvents.actorClientId} = any (${clients}), false)
    or coalesce(${auditEvents.actorSubjectId} in (
      select id from agent_instances where agent_client_id = any (${clients})), false)
    or coalesce(${auditEvents.detail} ->> 'agent_client' = any (${clients}::text[]), false)
  )`;
}
