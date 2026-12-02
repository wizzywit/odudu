import { FLOW_NAME_MAX, FLOW_STEP_MAX, flowSchema, flowStepSchema } from '@odudu/contracts/admin';
import { z } from 'zod';
import { contentWriteTool, line } from '#/service/write-tool';

export const createFlowTool = contentWriteTool({
  name: 'create_flow',
  description:
    'Creates a named sign-in flow that is not the default: it changes nothing about how people ' +
    'sign in until a person makes it the default, or a client names it, in the console. Send ' +
    'idempotency_key, a name and the steps in order, each an authenticator the tenant offers ' +
    '(get_flow_executions lists them under available) and whether it is required or ' +
    'alternative. Refused for a name another flow has and for a tenant at its limit of flows.',
  routeKey: 'POST /admin/tenants/:tenant/flows',
  capability: 'manage-tenant',
  what: 'flow',
  mode: 'create',
  audience: 'assistant',
  fields: {
    name: line(z.string().min(1).max(FLOW_NAME_MAX)).describe(
      `The flow's name, at most ${String(FLOW_NAME_MAX)} characters, unique in the tenant.`,
    ),
    steps: z
      .array(flowStepSchema)
      .max(FLOW_STEP_MAX)
      .describe(`The steps in the order they run, at most ${String(FLOW_STEP_MAX)}.`),
  },
  response: flowSchema,
});

export const flowWriteTools = [createFlowTool];
