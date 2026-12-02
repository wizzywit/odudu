import { describe, expect, it } from 'vitest';
import { callTool } from '@odudu-io/mcp-stdio/internal';
import { restoreBuiltinScopesTool, scopeRestoreTools } from '#/service/tools/scopes-restore';
import { respondingWith } from '#/testing/fake-caller';

const T = '/admin/tenants/:tenant';

describe('restore_builtin_scopes', () => {
  it('is one write for the assistant alone, for a holder of manage-tenant, spending a create', () => {
    expect(scopeRestoreTools).toEqual([restoreBuiltinScopesTool]);
    expect(restoreBuiltinScopesTool.routeKey).toBe(`POST ${T}/scopes/restore-builtins`);
    expect(restoreBuiltinScopesTool.capability).toBe('manage-tenant');
    expect(restoreBuiltinScopesTool.audience).toBe('assistant');
    expect(restoreBuiltinScopesTool.spends).toBe('create');
    expect(restoreBuiltinScopesTool.bodyFields).toEqual([]);
  });

  it('sends one POST with the key and no body, and answers the names it created', async () => {
    const caller = respondingWith({ created: ['email'] }, 200);
    const result = await callTool(restoreBuiltinScopesTool, caller, { idempotency_key: 'k-1' });
    expect(result.isError, JSON.stringify(result.structuredContent)).toBe(false);
    expect(caller.requests).toEqual([
      {
        method: 'POST',
        pattern: `${T}/scopes/restore-builtins`,
        params: {},
        query: {},
        idempotencyKey: 'k-1',
      },
    ]);
    expect(result.structuredContent).toEqual({ data: { created: ['email'] } });
  });

  it.each([
    ['no key', {}],
    ['a key with a space', { idempotency_key: 'a b' }],
    ['a body field', { idempotency_key: 'k', name: 'openid' }],
    ['an id', { idempotency_key: 'k', id: '0192a0a0-0000-7000-8000-000000000009' }],
  ])('refuses %s before any admin call', async (_label, input) => {
    const caller = respondingWith({ created: [] });
    const result = await callTool(restoreBuiltinScopesTool, caller, input);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { type: 'mcp:invalid_arguments' } });
    expect(caller.requests).toHaveLength(0);
  });

  it('says a refusal for the tenant’s limit as it was said, creating nothing', async () => {
    const caller = respondingWith(
      { type: 'about:blank', title: 'Conflict', status: 409, instance: '/x', detail: 'limit' },
      409,
    );
    const result = await callTool(restoreBuiltinScopesTool, caller, { idempotency_key: 'k' });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { status: 409, detail: 'limit' } });
  });
});
