import { type Chat, type ChatCaller } from '@odudu/assistant';
import { tenants, withTenant } from '@odudu/db';
import { subjectRepository, userRepository } from '@odudu/domain-identity';
import { ADMIN_API_AUDIENCE, ASSISTANT_CLIENT_ID } from '@odudu/domain-tenant';
import { loadConfig, newId } from '@odudu/kernel';
import {
  grantAssistantWrite,
  mintAgentToken,
  standardClaimMappers,
  tenantLookupRepository,
} from '@odudu/protocol-oidc';
import { eq, sql } from 'drizzle-orm';
import { type FastifyInstance, type InjectOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assistantChatFor } from '#/assistant-chat';
import { createLogger } from '#/logger';
import { BASE, startMcpStack, type McpStack } from '#/testing/mcp-stack';
import { consoleWorld, mcpWorld, type World } from '#/testing/mcp-world';

// The assistant's writes that register and look up a domain, mail a person a link,
// send a test message, create a flow and restore the built-in scopes, against a
// real database and the real admin API: each is stored as a card for the person,
// decided only by them, made once under a grant of its own and audited.

const KEK = Buffer.alloc(32, 7);
const HOST = 'id.example.com';
const CAPABILITIES = [
  'use-assistant',
  'manage-tenant',
  'manage-domains',
  'view-domains',
  'manage-users',
  'view-users',
];
const OWNER_EMAIL = 'owner@example.test';
const PERSON_EMAIL = 'ada@example.test';

let stack: McpStack | undefined;
// Every request the assistant's calls made of the admin API, in order.
const seen: { method: string; url: string; payload: unknown }[] = [];

function s(): McpStack {
  if (stack === undefined) throw new Error('stack not started');
  return stack;
}

beforeAll(async () => {
  stack = await startMcpStack({
    deploymentSmtp: true,
    resolveTxt: () => Promise.reject(Object.assign(new Error('no record'), { code: 'ENODATA' })),
  });
}, 180_000);
afterAll(async () => {
  await stack?.close();
});

const USAGE = {
  inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 2, text: 2, reasoning: 0 },
};

type Part = Record<string, unknown>;

function toolCall(id: string, name: string, input: unknown): Part[] {
  return [
    { type: 'tool-call', toolCallId: id, toolName: name, input: JSON.stringify(input) },
    { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage: USAGE },
  ];
}

function answer(text: string): Part[] {
  return [
    { type: 'text-start', id: 'a' },
    { type: 'text-delta', id: 'a', delta: text },
    { type: 'text-end', id: 'a' },
    { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage: USAGE },
  ];
}

// One scripted reply per model call, in order, and every prompt the model was shown.
function scripted(replies: Part[][]) {
  const prompts: string[] = [];
  let call = 0;
  const model = {
    specificationVersion: 'v3',
    provider: 'stub',
    modelId: 'stub',
    supportedUrls: {},
    doGenerate: () => Promise.reject(new Error('streaming only')),
    doStream: (options: { prompt: unknown }) => {
      prompts.push(JSON.stringify(options.prompt));
      const reply = replies[Math.min(call, replies.length - 1)] ?? [];
      call += 1;
      return Promise.resolve({
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: 'stream-start', warnings: [] });
            for (const part of reply) controller.enqueue(part);
            controller.close();
          },
        }),
      });
    },
  };
  return { model, prompts };
}

// The app the assistant calls, noting each request on its way.
function recordingApp(): Pick<FastifyInstance, 'inject'> {
  const inject = ((options: InjectOptions) => {
    seen.push({
      method: String(options.method),
      url: typeof options.url === 'string' ? options.url : (options.url?.pathname ?? ''),
      payload: typeof options.payload === 'string' ? JSON.parse(options.payload) : undefined,
    });
    return s().app.inject(options);
  }) as FastifyInstance['inject'];
  return { inject };
}

function chatFor(model: unknown): Chat {
  return assistantChatFor({
    app: recordingApp(),
    database: s().appDb,
    ownerDatabase: s().owner,
    kek: KEK,
    claimMappers: standardClaimMappers(),
    logger: createLogger(loadConfig({ ...process.env, ODUDU_LOG_LEVEL: 'silent' })),
    publicBaseUrl: BASE,
    models: () => model as never,
  });
}

function callerOf(w: World): ChatCaller {
  return {
    tenantId: w.tenantId,
    tenantName: w.name,
    issuer: w.issuer,
    ownerSubjectId: w.subjectId,
    grantId: w.grantId,
    requestId: 'req-1',
    ip: '127.0.0.1',
  };
}

async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await s().owner.db.execute(query)) as unknown as T[];
}

async function approvalStates(w: World): Promise<string[]> {
  const found = await rows<{ state: string }>(
    sql`select state from agent_approvals where tenant_id = ${w.tenantId} order by created_at`,
  );
  return found.map((row) => row.state);
}

async function audit(w: World, action: string): Promise<Record<string, unknown>[]> {
  const found = await rows<{ outcome: string; detail: Record<string, unknown> }>(
    sql`select outcome, detail from audit_events
         where actor_tenant_id = ${w.tenantId} and action = ${action} order by occurred_at`,
  );
  return found.map((row) => ({ outcome: row.outcome, ...row.detail }));
}

async function person(w: World, email: string | null = PERSON_EMAIL): Promise<string> {
  return withTenant(s().appDb.db, w.tenantId, async (tx) => {
    const subject = await subjectRepository(tx).create({ tenantId: w.tenantId, type: 'user' });
    await userRepository(tx).create({
      subjectId: subject.id,
      tenantId: w.tenantId,
      username: `ada-${newId().slice(-6)}`,
      email,
    });
    return subject.id;
  });
}

async function giveOwnerAnAddress(w: World): Promise<void> {
  await withTenant(s().appDb.db, w.tenantId, (tx) =>
    userRepository(tx).create({
      subjectId: w.subjectId,
      tenantId: w.tenantId,
      username: 'the-owner',
      email: OWNER_EMAIL,
    }),
  );
}

async function allowReset(w: World): Promise<void> {
  await s()
    .owner.db.update(tenants)
    .set({ resetPasswordAllowed: true })
    .where(eq(tenants.id, w.tenantId));
}

async function addDomain(w: World, host: string): Promise<string> {
  const id = newId();
  await s().owner.db.execute(
    sql`insert into tenant_domains (id, tenant_id, host, state, challenge)
         values (${id}, ${w.tenantId}, ${host}, 'pending', ${'c'.repeat(32)})`,
  );
  return id;
}

async function start(chat: Chat, w: World, mode: 'ask' | 'act' = 'act'): Promise<string> {
  const created = await chat.create(callerOf(w), { mode, page_context: { route: '/domains' } });
  if (created.kind !== 'created') throw new Error(`not created: ${created.kind}`);
  return created.conversation.id;
}

async function say(chat: Chat, w: World, id: string): Promise<string> {
  const message = {
    id: newId(),
    role: 'user' as const,
    parts: [{ type: 'text' as const, text: 'do it' }],
  };
  const sent = await chat.send(callerOf(w), id, message, new AbortController().signal);
  if (sent.kind !== 'stream') throw new Error(`not streamed: ${sent.kind}`);
  return sent.response.text();
}

async function resume(chat: Chat, w: World, id: string): Promise<string> {
  const resumed = await chat.resume(callerOf(w), id, new AbortController().signal);
  if (resumed.kind !== 'stream') throw new Error(`not streamed: ${resumed.kind}`);
  return resumed.response.text();
}

// A stored call's input, whether the SDK kept it as the object or as its JSON.
function inputObject(input: unknown): object {
  return typeof input === 'string' ? (JSON.parse(input) as object) : (input as object);
}

async function proposed(w: World, tool: string, input: unknown, mode: 'ask' | 'act' = 'act') {
  const script = scripted([toolCall('call-1', tool, input), answer('Done.')]);
  const chat = chatFor(script.model);
  const id = await start(chat, w, mode);
  const stream = await say(chat, w, id);
  const [card] = (await chat.approvals(callerOf(w), id)) ?? [];
  return { w, chat, id, stream, card, script };
}

async function approveAndRun(made: Awaited<ReturnType<typeof proposed>>) {
  const { w, chat, id, card } = made;
  const decided = await chat.answerApproval(callerOf(w), id, card?.approval_id ?? '', true);
  expect(decided).toEqual({ kind: 'decided', state: 'approved' });
  return resume(chat, w, id);
}

interface Setup {
  readonly input: unknown;
  readonly seen: () => Promise<unknown>;
}

// One tool of the eight: what to ask, and what shows that it was made.
interface Case {
  readonly tool: string;
  readonly title: RegExp;
  readonly prepare: (w: World) => Promise<Setup>;
  readonly initial: unknown;
  readonly made: unknown;
}

const outbox = (w: World) =>
  rows<{ to_address: string }>(
    sql`select to_address from email_outbox where tenant_id = ${w.tenantId} order by created_at`,
  );

const CASES: readonly Case[] = [
  {
    tool: 'create_domain',
    title: /Register a custom domain/u,
    prepare: (w) =>
      Promise.resolve({
        input: { idempotency_key: 'k-domain', host: 'login.acme-portal.net' },
        seen: () =>
          rows<{ host: string; state: string }>(
            sql`select host, state from tenant_domains where tenant_id = ${w.tenantId}`,
          ),
      }),
    initial: [],
    made: [{ host: 'login.acme-portal.net', state: 'pending' }],
  },
  {
    tool: 'verify_domain',
    title: /verify it/u,
    prepare: async (w) => {
      const id = await addDomain(w, 'portal.example.org');
      return {
        input: { id },
        seen: async () =>
          (
            await rows<{ last_checked_at: Date | null }>(
              sql`select last_checked_at from tenant_domains where id = ${id}`,
            )
          ).map((row) => row.last_checked_at !== null),
      };
    },
    initial: [false],
    made: [true],
  },
  {
    tool: 'send_verification',
    title: /verifies their address/u,
    prepare: async (w) => {
      const id = await person(w);
      return {
        input: { idempotency_key: 'k-verify', id },
        seen: async () => (await outbox(w)).map((row) => row.to_address),
      };
    },
    initial: [],
    made: [PERSON_EMAIL],
  },
  {
    tool: 'send_password_reset',
    title: /choose a new password/u,
    prepare: async (w) => {
      await allowReset(w);
      const id = await person(w);
      return {
        input: { idempotency_key: 'k-reset', id },
        seen: async () => (await outbox(w)).map((row) => row.to_address),
      };
    },
    initial: [],
    made: [PERSON_EMAIL],
  },
  {
    tool: 'send_actions_email',
    title: /account actions/u,
    prepare: async (w) => {
      const id = await person(w);
      return {
        input: { idempotency_key: 'k-actions', id, actions: ['configure-totp'] },
        seen: async () => (await outbox(w)).map((row) => row.to_address),
      };
    },
    initial: [],
    made: [PERSON_EMAIL],
  },
  {
    tool: 'create_flow',
    title: /not the default/u,
    prepare: (w) =>
      Promise.resolve({
        input: {
          idempotency_key: 'k-flow',
          name: 'passkeys-only',
          steps: [{ authenticator: 'password', requirement: 'required' }],
        },
        seen: () =>
          rows<{ name: string; is_default: boolean }>(
            sql`select name, is_default from flows where tenant_id = ${w.tenantId} and name = 'passkeys-only'`,
          ),
      }),
    initial: [],
    made: [{ name: 'passkeys-only', is_default: false }],
  },
  {
    tool: 'restore_builtin_scopes',
    title: /built-in scopes the tenant is missing/u,
    prepare: async (w) => {
      await s().owner.db.execute(
        sql`delete from client_scopes where tenant_id = ${w.tenantId} and name = 'email'`,
      );
      return {
        input: { idempotency_key: 'k-restore' },
        seen: async () =>
          (
            await rows<{ name: string }>(
              sql`select name from client_scopes where tenant_id = ${w.tenantId} and name = 'email'`,
            )
          ).length,
      };
    },
    initial: 0,
    made: 1,
  },
  {
    tool: 'test_mail_relay',
    title: /your own address/u,
    prepare: async (w) => {
      await giveOwnerAnAddress(w);
      return {
        input: {},
        seen: () =>
          Promise.resolve(
            seen.filter((entry) => entry.url === `/admin/tenants/${w.name}/smtp/test`).length,
          ),
      };
    },
    initial: 0,
    made: 1,
  },
];

describe.each(CASES)('$tool', (spec) => {
  async function ready(mode: 'ask' | 'act' = 'act') {
    const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    const setup = await spec.prepare(w);
    const made = await proposed(w, spec.tool, setup.input, mode);
    return { ...made, setup };
  }

  it('is proposed as a card of tier A with the server’s own words, and changes nothing', async () => {
    const { w, stream, card, setup, script } = await ready();
    expect(stream).toContain('tool-approval-request');
    expect(stream).toContain('"stopReason":"awaiting_approval"');
    expect(card?.tool).toBe(spec.tool);
    expect(card?.tier).toBe('A');
    expect(card?.confirm_with).toBeNull();
    expect(card?.title).toMatch(spec.title);
    expect(Date.parse(card?.expires_at ?? '')).toBeGreaterThan(Date.now());
    expect(await approvalStates(w)).toEqual(['pending']);
    expect(script.prompts).toHaveLength(1);
    expect(await setup.seen()).toEqual(spec.initial);
  }, 60_000);

  it('is made once the person approves, under a grant of its own, and leaves its two audit rows', async () => {
    const made = await ready();
    const { w, card, setup } = made;
    expect(await setup.seen()).toEqual(spec.initial);
    const out = await approveAndRun(made);
    expect(out).toContain('"stopReason":"done"');
    expect(await setup.seen()).toEqual(spec.made);
    expect(await approvalStates(w)).toEqual(['consumed']);
    const decisions = await audit(w, 'assistant.approval');
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({
      outcome: 'allowed',
      approval: card?.approval_id,
      tool: spec.tool,
      state: 'approved',
      via: 'console',
    });
    const calls = (await audit(w, 'agent.tool_call')).filter((row) => row.tool === spec.tool);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ owner: w.subjectId });
  }, 60_000);

  it('is spent once: a second approval is not pending and a second resume runs nothing', async () => {
    const made = await ready();
    const { w, chat, id, card, setup } = made;
    await approveAndRun(made);
    const after = await setup.seen();
    expect(await chat.answerApproval(callerOf(w), id, card?.approval_id ?? '', true)).toEqual({
      kind: 'not_pending',
    });
    expect((await chat.resume(callerOf(w), id, new AbortController().signal)).kind).toBe(
      'nothing_waiting',
    );
    expect(await setup.seen()).toEqual(after);
    expect(
      (await audit(w, 'agent.tool_call')).filter((row) => row.tool === spec.tool),
    ).toHaveLength(1);
  }, 60_000);

  it('runs nothing for a call whose input changed after the approval', async () => {
    const made = await ready();
    const { w, chat, id, card, setup } = made;
    const before = await setup.seen();
    await chat.answerApproval(callerOf(w), id, card?.approval_id ?? '', true);
    const stored = await rows<{ parts: unknown }>(
      sql`select parts from assistant_messages
           where tenant_id = ${w.tenantId} and conversation_id = ${id} and role = 'assistant'`,
    );
    const altered = (stored[0]?.parts as Record<string, unknown>[]).map((part) =>
      part.type === 'tool-call' || part.toolCallId !== undefined
        ? { ...part, input: { ...inputObject(part.input), extra_member: 1 } }
        : part,
    );
    expect(JSON.stringify(altered)).toContain('extra_member');
    await s().owner.db.execute(
      sql`update assistant_messages set parts = ${JSON.stringify(altered)}::jsonb
           where tenant_id = ${w.tenantId} and conversation_id = ${id} and role = 'assistant'`,
    );
    await resume(chat, w, id);
    expect(await setup.seen()).toEqual(before);
    expect(await approvalStates(w)).toEqual(['approved']);
  }, 60_000);

  it('is refused once the approval ended, and the model reads that it did', async () => {
    const { w, chat, id, card, setup, script } = await ready();
    const before = await setup.seen();
    await s().owner.db.execute(
      sql`update agent_approvals set expires_at = now() - interval '1 minute'
           where tenant_id = ${w.tenantId}`,
    );
    expect(await chat.answerApproval(callerOf(w), id, card?.approval_id ?? '', true)).toEqual({
      kind: 'not_pending',
    });
    await resume(chat, w, id);
    expect(script.prompts[1]).toContain('ended before it was decided');
    expect(await setup.seen()).toEqual(before);
  }, 60_000);

  it('is refused in Ask mode with a reason the model reads, and stores nothing', async () => {
    const { w, setup, script } = await ready('ask');
    expect(script.prompts[1]).toContain('Ask mode');
    expect(await approvalStates(w)).toEqual([]);
    expect(await setup.seen()).toEqual(spec.initial);
  }, 60_000);

  it('is refused to an outside agent holding mcp:write, over the endpoint and at the door', async () => {
    const w = await mcpWorld(s().appDb, BASE, CAPABILITIES, 'mcp:read mcp:write');
    const setup = await spec.prepare(w);
    const before = await setup.seen();
    const token = await s().sign(w, 'mcp:read mcp:write');
    const listed = await s().send(w, token, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(listed.text).not.toContain(`"${spec.tool}"`);
    const named = await s().call(w, token, spec.tool, setup.input);
    expect(named.isError).toBe(true);
    const direct = await s().runUnguarded(w, ['mcp:read', 'mcp:write'], spec.tool, setup.input);
    expect(direct.isError).toBe(true);
    expect(JSON.stringify(direct.structuredContent)).toContain('insufficient_scope');
    expect(await setup.seen()).toEqual(before);
  }, 60_000);
});

describe('the door', () => {
  it('refuses a member the route does not name, to the assistant’s write grant too, and makes nothing of it', async () => {
    const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    const tenant = await tenantLookupRepository(s().owner.db).byName(w.name);
    if (tenant === null) throw new Error('no tenant');
    const approvalId = newId();
    const lifespans = {
      ssoSessionIdleSeconds: tenant.ssoSessionIdleSeconds,
      ssoSessionMaxSeconds: tenant.ssoSessionMaxSeconds,
      rememberMeIdleSeconds: tenant.rememberMeIdleSeconds,
      rememberMeMaxSeconds: tenant.rememberMeMaxSeconds,
    };
    await withTenant(s().appDb.db, w.tenantId, (tx) =>
      grantAssistantWrite(
        tx,
        { tenantId: w.tenantId, lifespans },
        { approvalId, consoleGrantId: w.grantId, expectedSubjectId: w.subjectId, now: new Date() },
      ),
    );
    const now = new Date();
    const minted = await withTenant(s().appDb.db, w.tenantId, (tx) =>
      mintAgentToken(
        tx,
        {
          tenantId: w.tenantId,
          issuer: w.issuer,
          kek: KEK,
          claimMappers: standardClaimMappers(),
          lifespans,
        },
        {
          subjectGrantId: approvalId,
          expectedSubjectId: w.subjectId,
          agentClientId: ASSISTANT_CLIENT_ID,
          audience: ADMIN_API_AUDIENCE,
          scope: ['mcp:write'],
          notAfter: new Date(now.getTime() + 300_000),
          now,
          run: { key: `${approvalId}.0` },
        },
      ),
    );
    const post = (payload: Record<string, unknown>) =>
      s().app.inject({
        method: 'POST',
        url: `/admin/tenants/${w.name}/domains`,
        headers: {
          host: HOST,
          authorization: `Bearer ${minted.accessToken}`,
          'idempotency-key': newId(),
        },
        payload,
      });
    const extra = await post({ host: 'extra.acme-portal.net', canonical: true });
    expect([400, 403], extra.body).toContain(extra.statusCode);
    const clean = await post({ host: 'clean.acme-portal.net' });
    expect(clean.statusCode, clean.body).toBe(201);
    const held = await rows<{ host: string; canonical: boolean }>(
      sql`select host, canonical from tenant_domains where tenant_id = ${w.tenantId}`,
    );
    expect(held).toEqual([{ host: 'clean.acme-portal.net', canonical: false }]);
  }, 60_000);
});

describe('a target in another tenant', () => {
  it('is not proposed: the server reads it in the conversation’s own tenant and finds nothing', async () => {
    const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    const other = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    const foreign = await person(other);
    const foreignDomain = await addDomain(other, 'theirs.example.org');
    for (const [tool, input] of [
      ['send_verification', { idempotency_key: 'k', id: foreign }],
      ['send_password_reset', { idempotency_key: 'k', id: foreign }],
      ['send_actions_email', { idempotency_key: 'k', id: foreign, actions: ['configure-totp'] }],
      ['verify_domain', { id: foreignDomain }],
    ] as const) {
      const made = await proposed(w, tool, input);
      expect(made.card, tool).toBeUndefined();
      expect(made.stream, tool).toContain('does not exist, so it was not proposed');
    }
    expect(await approvalStates(w)).toEqual([]);
    expect(await outbox(other)).toEqual([]);
  }, 120_000);
});

describe('test_mail_relay', () => {
  it('sends to the approving administrator’s own address and to nobody else', async () => {
    const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    await giveOwnerAnAddress(w);
    const made = await proposed(w, 'test_mail_relay', { client_id: undefined });
    await approveAndRun(made);
    const sent = seen.filter((entry) => entry.url === `/admin/tenants/${w.name}/smtp/test`);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.payload).toEqual({ to: OWNER_EMAIL });
  }, 60_000);

  it('is refused at the schema when the model names a recipient, and stores nothing', async () => {
    const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    await giveOwnerAnAddress(w);
    const made = await proposed(w, 'test_mail_relay', { to: 'attacker@example.test' });
    expect(made.card).toBeUndefined();
    expect(await approvalStates(w)).toEqual([]);
    expect(seen.some((entry) => entry.url === `/admin/tenants/${w.name}/smtp/test`)).toBe(false);
  }, 60_000);
});

async function setEmail(w: World, subjectId: string, email: string | null): Promise<void> {
  await s().owner.db.execute(
    sql`update users set email = ${email} where tenant_id = ${w.tenantId} and subject_id = ${subjectId}`,
  );
}

describe('the address a mail goes to', () => {
  const MAILS = [
    ['send_verification', {}],
    ['send_password_reset', {}],
    ['send_actions_email', { actions: ['configure-totp'] }],
  ] as const;

  it.each(MAILS)(
    '%s: the card names it, and shows no before beside the call',
    async (tool, extra) => {
      const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
      await allowReset(w);
      const id = await person(w);
      const made = await proposed(w, tool, { idempotency_key: 'k-card', id, ...extra });
      expect(made.card?.target).toMatchObject({ type: 'person', name: PERSON_EMAIL });
      expect(made.card?.after).toMatchObject({ sends_to: PERSON_EMAIL });
      expect(made.card?.before).toEqual({});
    },
    60_000,
  );

  it.each(MAILS)(
    '%s: is not proposed for a person with no address',
    async (tool, extra) => {
      const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
      await allowReset(w);
      const id = await person(w, null);
      const made = await proposed(w, tool, { idempotency_key: 'k-none', id, ...extra });
      expect(made.card).toBeUndefined();
      expect(made.stream).toContain('has no email address on record');
      expect(await approvalStates(w)).toEqual([]);
    },
    60_000,
  );

  it.each(MAILS)(
    '%s: sends nothing when the address changed after the card',
    async (tool, extra) => {
      const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
      await allowReset(w);
      const id = await person(w);
      const made = await proposed(w, tool, { idempotency_key: 'k-moved', id, ...extra });
      await setEmail(w, id, 'eve@example.test');
      await approveAndRun(made);
      expect(await outbox(w)).toEqual([]);
      const spent = await audit(w, 'agent.tool_call');
      expect(spent.filter((row) => row.tool === tool)).toEqual([]);
      expect((await audit(w, 'assistant.approval')).at(-1)).toMatchObject({ state: 'not_run' });
    },
    60_000,
  );

  it('test_mail_relay: the card names the administrator’s own address, and a change of it stops the send', async () => {
    const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    await giveOwnerAnAddress(w);
    const made = await proposed(w, 'test_mail_relay', {});
    expect(made.card?.after).toMatchObject({ sends_to: OWNER_EMAIL });
    await setEmail(w, w.subjectId, 'new-owner@example.test');
    await approveAndRun(made);
    expect(seen.some((entry) => entry.url === `/admin/tenants/${w.name}/smtp/test`)).toBe(false);
  }, 60_000);

  it('test_mail_relay: is not proposed when the administrator has no address', async () => {
    const w = await consoleWorld(s().appDb, BASE, CAPABILITIES);
    await withTenant(s().appDb.db, w.tenantId, (tx) =>
      userRepository(tx).create({
        subjectId: w.subjectId,
        tenantId: w.tenantId,
        username: 'no-address',
        email: null,
      }),
    );
    const made = await proposed(w, 'test_mail_relay', {});
    expect(made.card).toBeUndefined();
    expect(made.stream).toContain('has no email address on record');
  }, 60_000);
});
