import { AGENT_WRITE_ROUTES, type AgentWriteRoute } from '#/service/agent-scope';

const TENANT = '/admin/tenants/:tenant';
const RETURN_TO = ['client_id', 'redirect_uri'] as const;

// The writes only the built-in assistant client's grant may make, beside the
// ones every agent may. A route here is admitted by the door for that grant
// and for no other agent token, so an outside agent holding `mcp:write`, which
// has no approval step, is never handed a write that needs one. The entries
// have the shape of `AGENT_WRITE_ROUTES` and are disjoint from it.
export const ASSISTANT_WRITE_ROUTES: readonly AgentWriteRoute[] = [
  {
    method: 'POST',
    pattern: `${TENANT}/domains`,
    target: 'none',
    body: 'fields',
    fields: ['host'],
  },
  {
    method: 'POST',
    pattern: `${TENANT}/domains/:id/verify`,
    target: 'none',
    body: 'fields',
    fields: [],
    bodyOptional: true,
  },
  {
    method: 'POST',
    pattern: `${TENANT}/subjects/:id/verification`,
    target: 'none',
    body: 'fields',
    fields: RETURN_TO,
    bodyOptional: true,
  },
  {
    method: 'POST',
    pattern: `${TENANT}/subjects/:id/password-reset`,
    target: 'none',
    body: 'fields',
    fields: RETURN_TO,
    bodyOptional: true,
  },
  {
    method: 'POST',
    pattern: `${TENANT}/subjects/:id/actions-email`,
    target: 'none',
    body: 'fields',
    fields: ['actions', ...RETURN_TO],
  },
  {
    method: 'POST',
    pattern: `${TENANT}/flows`,
    target: 'none',
    body: 'fields',
    fields: ['name', 'steps'],
  },
  {
    method: 'POST',
    pattern: `${TENANT}/scopes/restore-builtins`,
    target: 'none',
    body: 'fields',
    fields: [],
    bodyOptional: true,
  },
  {
    method: 'POST',
    pattern: `${TENANT}/smtp/test`,
    target: 'none',
    body: 'fields',
    fields: ['to', 'client_id'],
  },
];

// The writes the door admits to an agent token: the assistant's own list added to
// the shared one for the assistant grant, the shared one alone for any other.
export function agentWriteRoutes(
  agent: { readonly clientId: string; readonly assistant?: true },
  assistantRoutes: readonly AgentWriteRoute[] = ASSISTANT_WRITE_ROUTES,
): readonly AgentWriteRoute[] {
  return agent.assistant === true
    ? [...AGENT_WRITE_ROUTES, ...assistantRoutes]
    : AGENT_WRITE_ROUTES;
}
