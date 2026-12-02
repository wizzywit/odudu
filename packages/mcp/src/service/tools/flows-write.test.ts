import { flowSchema } from '@odudu/contracts/admin';
import { describe, expect, it } from 'vitest';
import { callTool } from '@odudu-io/mcp-stdio/internal';
import { createFlowTool, flowWriteTools } from '#/service/tools/flows-write';
import { respondingWith } from '#/testing/fake-caller';
import { describeCreateTool } from '#/testing/write-conformance';

const T = '/admin/tenants/:tenant';
const STEPS = [
  { authenticator: 'password', requirement: 'required' },
  { authenticator: 'otp', requirement: 'alternative', settings: { digits: 6 } },
];

describe('the flow write tool', () => {
  it('is one create, for the assistant alone, for a holder of manage-tenant', () => {
    expect(flowWriteTools).toEqual([createFlowTool]);
    expect(createFlowTool.routeKey).toBe(`POST ${T}/flows`);
    expect(createFlowTool.capability).toBe('manage-tenant');
    expect(createFlowTool.audience).toBe('assistant');
  });
});

describeCreateTool({
  tool: createFlowTool,
  response: flowSchema,
  pattern: `${T}/flows`,
  fields: { name: 'two-factor', steps: STEPS },
  required: ['name', 'steps'],
  text: ['name'],
  typed: ['name'],
  forbidden: { is_default: true, client_count: 3 },
});

describe('create_flow', () => {
  it('says the flow is not the default and changes nothing until a person makes it so', () => {
    expect(createFlowTool.description).toMatch(/not the default/u);
    expect(createFlowTool.description).toMatch(/until a person/u);
  });

  it('refuses a step list past the bound, an unknown requirement and a step with an extra member', async () => {
    const caller = respondingWith({}, 201);
    const base = { idempotency_key: 'k', name: 'n' };
    const step = { authenticator: 'password', requirement: 'required' };
    for (const steps of [
      Array.from({ length: 21 }, () => step),
      [{ authenticator: 'password', requirement: 'sometimes' }],
      [{ ...step, index: 0 }],
      [{ authenticator: '', requirement: 'required' }],
      'password',
    ]) {
      const result = await callTool(createFlowTool, caller, { ...base, steps });
      expect(result.isError, JSON.stringify(steps).slice(0, 60)).toBe(true);
    }
    expect(caller.requests).toHaveLength(0);
  });

  it('sends the steps as given, each in order, with its settings', async () => {
    const caller = respondingWith(
      {
        id: '0192a0a0-0000-7000-8000-000000000009',
        name: 'two-factor',
        is_default: false,
        steps: STEPS,
      },
      201,
    );
    const result = await callTool(createFlowTool, caller, {
      idempotency_key: 'k',
      name: 'two-factor',
      steps: STEPS,
    });
    expect(result.isError, JSON.stringify(result.structuredContent)).toBe(false);
    expect(caller.requests[0]?.body).toEqual({ name: 'two-factor', steps: STEPS });
  });
});
