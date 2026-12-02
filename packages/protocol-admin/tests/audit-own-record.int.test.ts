import { MAX_LIMIT } from '@odudu/contracts/admin';
import { withTenant } from '@odudu/db';
import { agentInstanceRepository } from '@odudu/domain-agents';
import { auditRepository, isOwnRecord, type AuditEventInput } from '@odudu/domain-audit';
import { ASSISTANT_CLIENT_ID, clientRepository } from '@odudu/domain-tenant';
import { newId } from '@odudu/kernel';
import { tokenGrantRepository } from '@odudu/protocol-oidc';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startAdminFixture, type AdminFixture } from '#/testing/admin-fixture';

let fixtureHandle: AdminFixture | undefined;
let fixture: AdminFixture;
beforeAll(async () => {
  fixtureHandle = await startAdminFixture();
  fixture = fixtureHandle;
}, 180_000);
afterAll(async () => {
  await fixtureHandle?.stop();
});

interface Item {
  id: string;
  occurred_at: string;
  action: string;
  actor_subject_id: string | null;
  actor_client_id: string | null;
  detail: Record<string, unknown>;
}

const HOUR = 3_600_000;

async function get(token: string, tenantName: string, path: string, query = '') {
  return fixture.http.inject({
    method: 'GET',
    url: `/admin/tenants/${tenantName}/${path}${query}`,
    headers: { authorization: `Bearer ${token}` },
  });
}

async function items(token: string, tenantName: string, query = ''): Promise<Item[]> {
  const res = await get(token, tenantName, 'audit', `?limit=${String(MAX_LIMIT)}${query}`);
  expect(res.statusCode).toBe(200);
  return res.json<{ items: Item[] }>().items;
}

async function plant(tenantId: string, event: AuditEventInput): Promise<void> {
  await withTenant(fixture.app.db, tenantId, (tx) => auditRepository(tx).record(event));
}

function assistantToken(tenantName: string): Promise<string> {
  return fixture.agentToken(tenantName, ['view-audit'], {
    scope: 'mcp:read',
    act: { sub: 'instance' },
    via: 'mcp',
    assistant: true,
  });
}

// One tenant holding rows of the assistant, of an agent instance of it, of an
// ordinary MCP agent and of people, each written in its own transaction so the
// rows have distinct times and a cursor can rest on any of them.
async function world() {
  const t = await fixture.createTenant(`own-${newId()}`);
  const { id: owner } = await fixture.createSubject(t.name, `owner-${newId()}`);
  const person = await fixture.createSubject(t.name, `person-${newId()}`);
  const mcpClient = await fixture.createConfidentialClient(t.name, {});
  const assistantDbId = await withTenant(fixture.app.db, t.id, async (tx) => {
    const client = await clientRepository(tx).byClientId(ASSISTANT_CLIENT_ID);
    if (client === null) throw new Error('no assistant client');
    return client.id;
  });
  const grantId = newId();
  const instance = newId();
  await withTenant(fixture.app.db, t.id, async (tx) => {
    await tokenGrantRepository(tx).create({
      id: grantId,
      tenantId: t.id,
      clientId: assistantDbId,
      subjectId: owner,
      scope: 'mcp:read',
      audience: ['https://odudu.test/mcp'],
    });
    await agentInstanceRepository(tx).mint({
      id: instance,
      tenantId: t.id,
      ownerSubjectId: owner,
      agentClientId: assistantDbId,
      parentInstanceId: null,
      rootGrantId: grantId,
      depth: 1,
      scope: 'mcp:read',
      expiresAt: new Date(Date.now() + HOUR),
      idleExpiresAt: null,
    });
  });
  const call = (clientId: string, tool: string): AuditEventInput => ({
    eventType: 'admin_access',
    action: 'agent.tool_call',
    outcome: 'allowed',
    actorSubjectId: owner,
    actorClientId: clientId,
    detail: { agent_client: clientId, owner, tool, route: 'GET /admin/tenants/:tenant/clients' },
  });
  const change = (action: 'assistant.turn' | 'assistant.approval' | 'assistant.text_read') =>
    ({
      eventType: 'admin_mutation',
      action,
      outcome: 'allowed',
      actorSubjectId: owner,
      detail: {},
    }) as const;
  const mine: AuditEventInput[] = [
    call(assistantDbId, 'list_clients'),
    change('assistant.turn'),
    change('assistant.approval'),
    change('assistant.text_read'),
    {
      eventType: 'admin_mutation',
      action: 'client.amend',
      outcome: 'allowed',
      actorSubjectId: instance,
      detail: {},
    },
  ];
  const others: AuditEventInput[] = [
    call(mcpClient.id, 'list_clients'),
    {
      eventType: 'admin_mutation',
      action: 'client.amend',
      outcome: 'allowed',
      actorSubjectId: person.id,
      detail: {},
    },
    { eventType: 'admin_mutation', action: 'client.amend', outcome: 'refused', detail: {} },
  ];
  // Interleaved, so no page is all of one kind.
  for (const [at, own] of mine.entries()) {
    await plant(t.id, own);
    const other = others[at];
    if (other !== undefined) await plant(t.id, other);
  }
  const reader = await fixture.adminToken(t.name, ['view-audit']);
  return { t, owner, instance, assistantDbId, reader, assistant: await assistantToken(t.name) };
}

type World = Awaited<ReturnType<typeof world>>;

function worldOf(w: World) {
  return {
    assistantClientIds: new Set([w.assistantDbId]),
    instanceSubjectIds: new Set([w.instance]),
  };
}

describe('the audit trail read by the assistant', () => {
  it('leaves out its own record, and shows a person every row', async () => {
    const w = await world();
    const person = await items(w.reader, w.t.name);
    const seen = await items(w.assistant, w.t.name);
    const own = person.filter((row) =>
      isOwnRecord(
        {
          action: row.action,
          actorClientId: row.actor_client_id,
          actorSubjectId: row.actor_subject_id,
          detail: row.detail,
        },
        worldOf(w),
      ),
    );
    expect(own.length).toBe(5);
    expect(person.length).toBeGreaterThanOrEqual(8);
    expect(seen.map((row) => row.id).sort()).toEqual(
      person
        .filter((row) => !own.includes(row))
        .map((row) => row.id)
        .sort(),
    );
    expect(seen.some((row) => row.action.startsWith('assistant.'))).toBe(false);
    expect(seen.some((row) => row.actor_client_id === w.assistantDbId)).toBe(false);
    expect(seen.some((row) => row.actor_subject_id === w.instance)).toBe(false);
  });

  it('keeps a row with no actor or no client, which a plain NOT would drop', async () => {
    const w = await world();
    const seen = await items(w.assistant, w.t.name);
    expect(seen.some((row) => row.actor_subject_id === null)).toBe(true);
    expect(seen.some((row) => row.actor_client_id === null)).toBe(true);
  });

  it('counts what it lists, and a person counts the rows it may not see', async () => {
    const w = await world();
    const listed = await items(w.assistant, w.t.name);
    const counted = await get(w.assistant, w.t.name, 'audit/count');
    expect(counted.json()).toEqual({ count: listed.length, capped: false });
    const personCount = await get(w.reader, w.t.name, 'audit/count');
    expect(personCount.json<{ count: number }>().count).toBe(listed.length + 5);
  });

  it.each([
    ['an assistant event type and action', '&event_type=admin_mutation&action=assistant.turn'],
    ['the action of its own approvals', '&action=assistant.approval'],
    ['the report action', '&action=assistant.text_read'],
    ['the agent tool call action', '&action=agent.tool_call'],
  ])('shows no own row when filtered to %s', async (_name, query) => {
    const w = await world();
    for (const row of await items(w.assistant, w.t.name, query)) {
      expect(row.actor_client_id).not.toBe(w.assistantDbId);
      expect(row.action.startsWith('assistant.')).toBe(false);
    }
    const count = await get(w.assistant, w.t.name, 'audit/count', `?${query.slice(1)}`);
    expect(count.json<{ count: number }>().count).toBe(
      (await items(w.assistant, w.t.name, query)).length,
    );
  });

  it('shows nothing of an agent instance of the assistant, named as the actor', async () => {
    const w = await world();
    expect(await items(w.assistant, w.t.name, `&actor_subject_id=${w.instance}`)).toEqual([]);
    const count = await get(
      w.assistant,
      w.t.name,
      'audit/count',
      `?actor_subject_id=${w.instance}`,
    );
    expect(count.json()).toEqual({ count: 0, capped: false });
    expect(await items(w.reader, w.t.name, `&actor_subject_id=${w.instance}`)).toHaveLength(1);
  });

  it('shows no own row on a page resumed from a cursor a person took on one', async () => {
    const w = await world();
    const ownIds = new Set(
      (await items(w.reader, w.t.name))
        .filter(
          (row) => row.action.startsWith('assistant.') || row.actor_client_id === w.assistantDbId,
        )
        .map((row) => row.id),
    );
    let cursor: string | undefined;
    let resumedAfterOwn: string | undefined;
    for (let page = 0; page < 20 && resumedAfterOwn === undefined; page += 1) {
      const res = await get(
        w.reader,
        w.t.name,
        'audit',
        `?limit=1${cursor === undefined ? '' : `&cursor=${encodeURIComponent(cursor)}`}`,
      );
      const body = res.json<{ items: Item[]; next?: string }>();
      if (body.next === undefined) break;
      if (ownIds.has(body.items[0]?.id ?? '')) resumedAfterOwn = body.next;
      cursor = body.next;
    }
    expect(resumedAfterOwn).toBeDefined();
    const resumed = await get(
      w.assistant,
      w.t.name,
      'audit',
      `?limit=1&cursor=${encodeURIComponent(resumedAfterOwn ?? '')}`,
    );
    expect(resumed.statusCode).toBe(200);
    for (const row of resumed.json<{ items: Item[] }>().items)
      expect(ownIds.has(row.id)).toBe(false);
  });

  it('shows no own row for a date range drawn around one', async () => {
    const w = await world();
    const person = await items(w.reader, w.t.name);
    const turn = person.find((row) => row.action === 'assistant.turn');
    expect(turn).toBeDefined();
    const at = new Date(turn?.occurred_at ?? '').getTime();
    const range = `&from=${new Date(at - 1).toISOString()}&to=${new Date(at + 1).toISOString()}`;
    expect((await items(w.reader, w.t.name, range)).some((row) => row.id === turn?.id)).toBe(true);
    expect((await items(w.assistant, w.t.name, range)).some((row) => row.id === turn?.id)).toBe(
      false,
    );
    const count = await get(w.assistant, w.t.name, 'audit/count', `?${range.slice(1)}`);
    expect(count.json<{ count: number }>().count).toBe(
      (await items(w.assistant, w.t.name, range)).length,
    );
  });

  it('pages under the largest limit however many rows it holds, own rows among them', async () => {
    const w = await world();
    await withTenant(fixture.app.db, w.t.id, (tx) =>
      auditRepository(tx).recordAll(
        Array.from({ length: MAX_LIMIT * 3 }, (_, at) => ({
          eventType: 'admin_mutation' as const,
          action: at % 2 === 0 ? ('assistant.turn' as const) : ('client.amend' as const),
          outcome: 'allowed' as const,
          detail: {},
        })),
      ),
    );
    const over = await get(w.assistant, w.t.name, 'audit', `?limit=${String(MAX_LIMIT + 1)}`);
    expect(over.statusCode).toBe(200);
    expect(over.json<{ items: Item[] }>().items.length).toBeLessThanOrEqual(MAX_LIMIT);
    const first = await get(w.assistant, w.t.name, 'audit', `?limit=${String(MAX_LIMIT)}`);
    const page = first.json<{ items: Item[]; next?: string }>();
    expect(page.items.length).toBe(MAX_LIMIT);
    expect(page.next).toBeDefined();
    const second = await get(
      w.assistant,
      w.t.name,
      'audit',
      `?limit=${String(MAX_LIMIT)}&cursor=${encodeURIComponent(page.next ?? '')}`,
    );
    const rest = second.json<{ items: Item[] }>().items;
    expect(rest.length).toBeLessThanOrEqual(MAX_LIMIT);
    for (const row of [...page.items, ...rest]) expect(row.action).not.toBe('assistant.turn');
  });

  it('shows nothing of a foreign tenant, and is refused at its path', async () => {
    const w = await world();
    const other = await world();
    const seen = await items(w.assistant, w.t.name);
    const foreign = new Set((await items(other.reader, other.t.name)).map((row) => row.id));
    expect(seen.some((row) => foreign.has(row.id))).toBe(false);
    const res = await get(w.assistant, other.t.name, 'audit');
    expect([401, 403]).toContain(res.statusCode);
    expect([401, 403]).toContain((await get(w.assistant, other.t.name, 'audit/count')).statusCode);
  });

  it('is refused the export, as every agent is', async () => {
    const w = await world();
    const res = await get(w.assistant, w.t.name, 'audit/export');
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ detail: 'insufficient_scope' });
  });
});
