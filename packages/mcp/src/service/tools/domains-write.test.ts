import { domainSchema } from '@odudu/contracts/admin';
import { describe, expect, it } from 'vitest';
import { callTool } from '@odudu-io/mcp-stdio/internal';
import {
  createDomainTool,
  domainWriteTools,
  verifyDomainTool,
} from '#/service/tools/domains-write';
import { exampleOf } from '#/testing/example-of';
import { respondingWith } from '#/testing/fake-caller';
import { describeCreateTool } from '#/testing/write-conformance';

const ID = '0192a0a0-0000-7000-8000-000000000009';
const T = '/admin/tenants/:tenant';

describe('the domain write tools', () => {
  it('are two, for the assistant alone, each for a holder of manage-domains', () => {
    expect(domainWriteTools.map((tool) => tool.name)).toEqual(['create_domain', 'verify_domain']);
    for (const tool of domainWriteTools) {
      expect(tool.capability).toBe('manage-domains');
      expect(tool.audience).toBe('assistant');
    }
    expect(createDomainTool.routeKey).toBe(`POST ${T}/domains`);
    expect(verifyDomainTool.routeKey).toBe(`POST ${T}/domains/:id/verify`);
  });
});

describeCreateTool({
  tool: createDomainTool,
  response: domainSchema,
  pattern: `${T}/domains`,
  fields: { host: 'login.example.com' },
  required: ['host'],
  text: ['host'],
  typed: ['host'],
  forbidden: { canonical: true, state: 'verified', verified_at: '2026-01-01T00:00:00.000Z' },
});

describe('create_domain', () => {
  it('says it neither verifies the domain nor makes it the address', () => {
    expect(createDomainTool.description).toMatch(/does not verify/u);
    expect(createDomainTool.description).toMatch(/does not make it the tenant’s address/u);
  });
});

describe('verify_domain', () => {
  const answer = exampleOf(domainSchema);

  it('sends one POST with no key, no body and the id, nothing else', async () => {
    const caller = respondingWith(answer);
    const result = await callTool(verifyDomainTool, caller, { id: ID });
    expect(result.isError, JSON.stringify(result.structuredContent)).toBe(false);
    expect(caller.requests).toEqual([
      {
        method: 'POST',
        pattern: `${T}/domains/:id/verify`,
        params: { id: ID },
        query: {},
        unkeyed: true,
      },
    ]);
    expect(Object.keys(result.structuredContent)).toEqual(['data']);
  });

  it('spends a mutating call, and is hinted as neither read-only nor destructive', () => {
    expect(verifyDomainTool.spends).toBe('mutating');
    expect(verifyDomainTool.annotations).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    });
    expect(verifyDomainTool.bodyFields).toEqual([]);
  });

  it.each([
    ['a body field', { id: ID, host: 'x.example.com' }],
    ['a key', { id: ID, idempotency_key: 'k' }],
    ['no id', {}],
    ['an id that is not a UUID', { id: '../x' }],
    ['a tenant', { id: ID, tenant: 'other' }],
    ['a header', { id: ID, headers: { cookie: 'x' } }],
  ])('refuses %s before any admin call', async (_label, input) => {
    const caller = respondingWith(answer);
    const result = await callTool(verifyDomainTool, caller, input);
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { type: 'mcp:invalid_arguments' } });
    expect(caller.requests).toHaveLength(0);
  });

  it.each([
    [409, 'another tenant verified it first'],
    [429, 'looked up too recently'],
    [404, 'not found'],
  ])('says the admin API’s %i as it said it', async (status, detail) => {
    const caller = respondingWith(
      { type: 'about:blank', title: 'Refused', status, instance: '/x', detail },
      status,
    );
    const result = await callTool(verifyDomainTool, caller, { id: ID });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ error: { status, detail } });
  });

  it('refuses an answer that is not a domain, without echoing it', async () => {
    const result = await callTool(verifyDomainTool, respondingWith(['leaked-text']), { id: ID });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain('leaked-text');
  });
});
