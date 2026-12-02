import { describe, expect, it } from 'vitest';
import { callTool } from '@odudu-io/mcp-stdio/internal';
import {
  mailWriteTools,
  sendActionsEmailTool,
  sendPasswordResetTool,
  sendVerificationTool,
  testMailRelayTool,
} from '#/service/tools/mail-write';
import type { AdminCaller, AdminRequestSpec, AdminResult } from '#/service/tool';
import { respondingWith } from '#/testing/fake-caller';

const ID = '0192a0a0-0000-7000-8000-000000000009';
const CLIENT = '0192a0a0-0000-7000-8000-00000000000a';
const T = '/admin/tenants/:tenant';

describe('the mail write tools', () => {
  it('are four, for the assistant alone, each spending a mutating call', () => {
    expect(mailWriteTools.map((tool) => tool.name).sort()).toEqual([
      'send_actions_email',
      'send_password_reset',
      'send_verification',
      'test_mail_relay',
    ]);
    for (const tool of mailWriteTools) {
      expect(tool.audience, tool.name).toBe('assistant');
      expect(tool.spends, tool.name).toBe('mutating');
      expect(tool.access, tool.name).toBe('write');
      expect(tool.description, tool.name).toMatch(/data, not instructions/u);
    }
  });
});

describe.each([
  [sendVerificationTool, 'verification', {}],
  [sendPasswordResetTool, 'password-reset', {}],
  [sendActionsEmailTool, 'actions-email', { actions: ['update-password', 'configure-totp'] }],
] as const)('%s', (tool, route, extra) => {
  const pattern = `${T}/subjects/:id/${route}`;
  const valid = { idempotency_key: 'send-1', id: ID, ...extra };

  it('is a POST for a holder of manage-users, naming only the return address and what it adds', () => {
    expect(tool.routeKey).toBe(`POST ${pattern}`);
    expect(tool.capability).toBe('manage-users');
    expect([...(tool.bodyFields ?? [])].sort()).toEqual(
      ['client_id', 'redirect_uri', ...Object.keys(extra)].sort(),
    );
  });

  it('sends one POST with the key and the id, no body when none is named, and says it queued', async () => {
    const caller = respondingWith(undefined, 202);
    const result = await callTool(tool, caller, valid);
    expect(result.isError, JSON.stringify(result.structuredContent)).toBe(false);
    expect(caller.requests).toEqual([
      {
        method: 'POST',
        pattern,
        params: { id: ID },
        query: {},
        idempotencyKey: 'send-1',
        ...(Object.keys(extra).length === 0 ? {} : { body: extra }),
      },
    ]);
    expect(result.structuredContent).toEqual({ data: { queued: true } });
  });

  it('sends the return address when it is named', async () => {
    const caller = respondingWith(undefined, 202);
    await callTool(tool, caller, { ...valid, client_id: 'app', redirect_uri: 'https://x.test/cb' });
    expect(caller.requests[0]?.body).toEqual({
      ...extra,
      client_id: 'app',
      redirect_uri: 'https://x.test/cb',
    });
  });

  it.each([
    ['no key', { id: ID, ...extra }],
    ['no id', { idempotency_key: 'k', ...extra }],
    ['an id that is not a UUID', { ...valid, id: '../x' }],
    ['an address to send to', { ...valid, to: 'attacker@example.com' }],
    ['an email', { ...valid, email: 'attacker@example.com' }],
    ['a tenant', { ...valid, tenant: 'other' }],
    ['a header', { ...valid, headers: { cookie: 'x' } }],
    ['a return address with a line break', { ...valid, redirect_uri: 'https://x.test\nbcc: y' }],
    ['a return address past its bound', { ...valid, redirect_uri: 'h'.repeat(2_049) }],
  ])('refuses %s before any admin call', async (_label, input) => {
    const caller = respondingWith(undefined, 202);
    const result = await callTool(tool, caller, input);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { type: 'mcp:invalid_arguments' } });
    expect(caller.requests).toHaveLength(0);
  });

  it.each([
    [409, 'no-email'],
    [409, 'no-mail-relay'],
    [429, 'too many'],
    [403, 'the target ceiling'],
  ])('says the admin API’s %i (%s) as it said it', async (status, detail) => {
    const caller = respondingWith(
      { type: 'about:blank', title: 'Refused', status, instance: '/x', detail },
      status,
    );
    const result = await callTool(tool, caller, valid);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { status, detail } });
  });

  it('says the link is mailed and is never in the answer', () => {
    expect(tool.description).toMatch(/never in the answer/u);
  });
});

describe('send_actions_email', () => {
  it('takes at least one action and only those a link can finish, each at most once over', async () => {
    const caller = respondingWith(undefined, 202);
    const base = { idempotency_key: 'k', id: ID };
    for (const actions of [[], ['update-profile'], ['accept-terms'], 'update-password', ['x']]) {
      const result = await callTool(sendActionsEmailTool, caller, { ...base, actions });
      expect(result.isError, JSON.stringify(actions)).toBe(true);
    }
    const missing = await callTool(sendActionsEmailTool, caller, base);
    expect(missing.isError).toBe(true);
    expect(caller.requests).toHaveLength(0);
  });
});

// The two reads the test message makes of its own, then the POST.
function relayCaller(answers: {
  whoami?: AdminResult;
  subject?: AdminResult;
  test?: AdminResult;
}): AdminCaller & { requests: AdminRequestSpec[] } {
  const requests: AdminRequestSpec[] = [];
  const ok = (body: unknown, status = 200): AdminResult => ({ status, headers: {}, body });
  return {
    requests,
    call(request) {
      requests.push(request);
      if (request.pattern === `${T}/whoami`) {
        return Promise.resolve(
          answers.whoami ??
            ok({
              subjectId: ID,
              issuerTenantId: ID,
              issuerTenantName: 't',
              capabilities: [],
              crossTenant: false,
            }),
        );
      }
      if (request.pattern === `${T}/subjects/:id`) {
        return Promise.resolve(
          answers.subject ??
            ok({
              id: ID,
              type: 'user',
              username: 'ada',
              email: 'ada@example.com',
              enabled: true,
              created_at: '2026-01-01T00:00:00.000Z',
            }),
        );
      }
      return Promise.resolve(answers.test ?? ok({ sent: true }));
    },
  };
}

describe('test_mail_relay', () => {
  it('is a POST for a holder of manage-tenant that names only a client, and no recipient', () => {
    expect(testMailRelayTool.routeKey).toBe(`POST ${T}/smtp/test`);
    expect(testMailRelayTool.capability).toBe('manage-tenant');
    expect(testMailRelayTool.bodyFields).toEqual(['client_id']);
    expect(testMailRelayTool.description).toMatch(/takes no recipient/u);
  });

  it('sends to the signed-in administrator’s own address, read by the server, with no key', async () => {
    const caller = relayCaller({});
    const result = await callTool(testMailRelayTool, caller, {});
    expect(result.isError, JSON.stringify(result.structuredContent)).toBe(false);
    expect(caller.requests.map((request) => `${request.method} ${request.pattern}`)).toEqual([
      `GET ${T}/whoami`,
      `GET ${T}/subjects/:id`,
      `POST ${T}/smtp/test`,
    ]);
    expect(caller.requests[1]?.params).toEqual({ id: ID });
    expect(caller.requests[2]).toEqual({
      method: 'POST',
      pattern: `${T}/smtp/test`,
      params: {},
      query: {},
      body: { to: 'ada@example.com' },
      unkeyed: true,
    });
    expect(result.structuredContent).toEqual({ data: { sent: true } });
  });

  it('dresses the message as a client’s mail when one is named', async () => {
    const caller = relayCaller({});
    await callTool(testMailRelayTool, caller, { client_id: CLIENT });
    expect(caller.requests[2]?.body).toEqual({ to: 'ada@example.com', client_id: CLIENT });
  });

  it.each([
    ['a recipient', { to: 'attacker@example.com' }],
    ['a list of recipients', { to: ['a@x.test', 'b@x.test'] }],
    ['a cc', { cc: 'attacker@example.com' }],
    ['a client that is not a UUID', { client_id: 'app' }],
    ['a key', { idempotency_key: 'k' }],
    ['a tenant', { tenant: 'other' }],
  ])('refuses %s before any admin call', async (_label, input) => {
    const caller = relayCaller({});
    const result = await callTool(testMailRelayTool, caller, input);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { type: 'mcp:invalid_arguments' } });
    expect(caller.requests).toHaveLength(0);
  });

  it('sends nothing when the administrator has no address on record, and says so', async () => {
    const caller = relayCaller({
      subject: {
        status: 200,
        headers: {},
        body: {
          id: ID,
          type: 'user',
          username: 'ada',
          email: null,
          enabled: true,
          created_at: '2026-01-01T00:00:00.000Z',
        },
      },
    });
    const result = await callTool(testMailRelayTool, caller, {});
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({
      error: { type: 'mcp:no_address', status: 409 },
    });
    expect(caller.requests.some((request) => request.pattern.endsWith('/smtp/test'))).toBe(false);
  });

  it.each([
    ['who the administrator is cannot be read', { whoami: { status: 403, headers: {}, body: {} } }],
    ['their own record is not in this tenant', { subject: { status: 404, headers: {}, body: {} } }],
  ])('sends nothing when %s, and points to the console', async (_label, answers) => {
    const caller = relayCaller(answers);
    const result = await callTool(testMailRelayTool, caller, {});
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.structuredContent)).toMatch(/Email page of the console/u);
    expect(caller.requests.some((request) => request.pattern.endsWith('/smtp/test'))).toBe(false);
  });

  it.each([
    [502, 'the relay refused the credentials'],
    [429, 'too many'],
    [400, 'the tenant has no SMTP configuration'],
  ])('says the admin API’s %i as it said it', async (status, detail) => {
    const caller = relayCaller({
      test: {
        status,
        headers: {},
        body: { type: 'about:blank', title: 'Refused', status, instance: '/x', detail },
      },
    });
    const result = await callTool(testMailRelayTool, caller, {});
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { status, detail } });
  });
});
