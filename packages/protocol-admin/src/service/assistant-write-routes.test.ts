import { MCP_READ_SCOPE, MCP_WRITE_SCOPE } from '@odudu/domain-tenant';
import { describe, expect, it } from 'vitest';
import {
  AGENT_WRITE_ROUTES,
  agentBodyAdmitted,
  agentWriteNeedsEndpoint,
  scopeAdmits,
  type AgentWriteRoute,
} from '#/service/agent-scope';
import { agentWriteRoutes, ASSISTANT_WRITE_ROUTES } from '#/service/assistant-write-routes';
import { ADMIN_ROUTES } from '#/service/capability';

const PATTERN = '/admin/tenants/:tenant/domains/:id';
const ASSISTANT_ONLY: readonly AgentWriteRoute[] = [
  { method: 'DELETE', pattern: PATTERN, target: 'none', body: 'fields', fields: [] },
];
const probe = ADMIN_ROUTES.find((entry) => entry.method === 'DELETE' && entry.pattern === PATTERN);
if (probe === undefined) throw new Error('the probe route is gone');
const outside = { clientId: 'c', ownerSubjectId: 's' };
const assistant = { ...outside, assistant: true as const };

describe('the writes the door admits to the assistant alone', () => {
  it('is disjoint from the writes every agent may make', () => {
    const shared = new Set(AGENT_WRITE_ROUTES.map((entry) => `${entry.method} ${entry.pattern}`));
    for (const entry of ASSISTANT_WRITE_ROUTES) {
      expect(shared.has(`${entry.method} ${entry.pattern}`), entry.pattern).toBe(false);
    }
  });

  it('is the shared list alone for an outside agent token', () => {
    expect(agentWriteRoutes(outside, ASSISTANT_ONLY)).toBe(AGENT_WRITE_ROUTES);
  });

  it('adds its own list to the shared one for the built-in assistant client', () => {
    expect(agentWriteRoutes(assistant, ASSISTANT_ONLY)).toEqual([
      ...AGENT_WRITE_ROUTES,
      ...ASSISTANT_ONLY,
    ]);
  });

  it('refuses an outside agent holding mcp:write a route only the assistant has, and admits the assistant', () => {
    const scopes = [MCP_READ_SCOPE, MCP_WRITE_SCOPE];
    const refused = agentWriteRoutes(outside, ASSISTANT_ONLY);
    const admitted = agentWriteRoutes(assistant, ASSISTANT_ONLY);
    expect(scopeAdmits(scopes, probe, false, refused)).toBe(false);
    expect(scopeAdmits(scopes, probe, false, admitted)).toBe(true);
  });

  it('refuses the assistant a route in neither list, and a body field the entry does not name', () => {
    const routes = agentWriteRoutes(assistant, ASSISTANT_ONLY);
    expect(scopeAdmits([MCP_WRITE_SCOPE], probe, false, agentWriteRoutes(assistant, []))).toBe(
      false,
    );
    expect(agentBodyAdmitted(probe, undefined, routes)).toBe(true);
    expect(agentBodyAdmitted(probe, { name: 'x' }, routes)).toBe(false);
  });

  it('holds a removal to the endpoint that counts it', () => {
    expect(agentWriteNeedsEndpoint(probe, agentWriteRoutes(assistant, ASSISTANT_ONLY))).toBe(true);
  });

  it('is admitted for no read scope', () => {
    const routes = agentWriteRoutes(assistant, ASSISTANT_ONLY);
    expect(scopeAdmits([MCP_READ_SCOPE], probe, false, routes)).toBe(false);
  });
});

describe('the assistant’s own list', () => {
  const routeOf = (entry: AgentWriteRoute) => {
    const found = ADMIN_ROUTES.find(
      (candidate) => candidate.method === entry.method && candidate.pattern === entry.pattern,
    );
    if (found === undefined) throw new Error(`no admin route ${entry.pattern}`);
    return found;
  };
  const routes = agentWriteRoutes(assistant);

  it('names only routes that exist, each once', () => {
    const keys = ASSISTANT_WRITE_ROUTES.map((entry) => `${entry.method} ${entry.pattern}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of ASSISTANT_WRITE_ROUTES) expect(routeOf(entry).method).toBe(entry.method);
  });

  it('refuses every one of them to an outside agent holding mcp:write', () => {
    for (const entry of ASSISTANT_WRITE_ROUTES) {
      expect(scopeAdmits([MCP_WRITE_SCOPE], routeOf(entry), false, AGENT_WRITE_ROUTES)).toBe(false);
      expect(scopeAdmits([MCP_WRITE_SCOPE], routeOf(entry), false, routes)).toBe(true);
    }
  });

  it('admits a missing body only where the route reads none or every member is optional', () => {
    const open = ASSISTANT_WRITE_ROUTES.filter((entry) => entry.bodyOptional === true).map(
      (entry) => entry.pattern.replace('/admin/tenants/:tenant', ''),
    );
    expect(open.sort()).toEqual([
      '/domains/:id/verify',
      '/scopes/restore-builtins',
      '/subjects/:id/password-reset',
      '/subjects/:id/verification',
    ]);
    for (const entry of ASSISTANT_WRITE_ROUTES) {
      expect(agentBodyAdmitted(routeOf(entry), undefined, routes), entry.pattern).toBe(
        entry.bodyOptional === true,
      );
    }
  });

  it('holds every body to the members the entry names', () => {
    for (const entry of ASSISTANT_WRITE_ROUTES) {
      const body = Object.fromEntries(entry.fields.map((field) => [field, 'x']));
      expect(agentBodyAdmitted(routeOf(entry), body, routes), entry.pattern).toBe(true);
      expect(agentBodyAdmitted(routeOf(entry), { ...body, enabled: true }, routes)).toBe(false);
      expect(agentBodyAdmitted(routeOf(entry), [], routes)).toBe(false);
    }
  });

  it('holds each to the endpoint that counts what it adds', () => {
    for (const entry of ASSISTANT_WRITE_ROUTES) {
      expect(agentWriteNeedsEndpoint(routeOf(entry), routes), entry.pattern).toBe(true);
    }
  });
});
