import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { ADMIN_ROUTES } from '@odudu/protocol-admin';
import { NOT_TOOLS, TOOLS } from '#/service/catalogue';

// Lists that answer a small fixed set whole: the built-in scopes, at most twenty
// theme versions, and the handful of ways one subject signs in.
const UNPAGED_LISTS = [
  'list_flows',
  'list_subject_credentials',
  'list_builtin_scopes',
  'list_theme_versions',
  'list_client_theme_versions',
];

// The tools whose answer leaves out members of the route's, and which: a relay's
// login and whether it holds a password, and the id of a credential, which a
// removal names. A member the schema does not name is dropped from what a tool
// answers, so the model never has it.
const NARROWED: Readonly<Record<string, readonly string[]>> = {
  get_smtp_status: ['password_set', 'username'],
  list_subject_credentials: ['id'],
};

function memberNames(schema: z.ZodType | undefined): string[] {
  if (schema === undefined) return [];
  const names = new Set<string>();
  const walk = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    for (const [key, value] of Object.entries(node) as [string, unknown][]) {
      if (key === 'properties' && typeof value === 'object' && value !== null) {
        for (const name of Object.keys(value)) names.add(name);
      }
      walk(value);
    }
  };
  walk(z.toJSONSchema(schema, { io: 'output', unrepresentable: 'any' }));
  return [...names].sort();
}

describe('the catalogue', () => {
  it('lists every tool input as a JSON schema that takes no key it does not name', () => {
    for (const tool of TOOLS) {
      const schema = z.toJSONSchema(tool.input, { io: 'input', unrepresentable: 'any' });
      expect(schema.type, tool.name).toBe('object');
      expect(schema.additionalProperties, tool.name).toBe(false);
    }
  });

  it('bounds the page size of every list in the schema a client sees', () => {
    const paged = TOOLS.filter(
      (tool) => tool.name.startsWith('list_') && !UNPAGED_LISTS.includes(tool.name),
    );
    expect(paged.length).toBeGreaterThan(10);
    for (const tool of paged) {
      const schema = z.toJSONSchema(tool.input, { io: 'input', unrepresentable: 'any' });
      expect(schema.properties?.limit, tool.name).toMatchObject({ maximum: 200, minimum: 1 });
    }
  });

  it('has exactly twelve tools that write for an agent: PATCHes of descriptive fields, POSTs that create, a PUT and a DELETE of wording, and two PUTs of a theme draft', () => {
    const writes = TOOLS.filter((tool) => tool.access === 'write' && tool.audience !== 'assistant');
    expect(writes.map((tool) => tool.name)).toEqual([
      'clear_message_override',
      'create_group',
      'create_role',
      'create_scope',
      'set_message_override',
      'update_client_metadata',
      'update_client_theme_draft',
      'update_group_description',
      'update_role_description',
      'update_scope_metadata',
      'update_tenant_text_settings',
      'update_theme_draft',
    ]);
    const prefixes: Record<string, string> = {
      POST: 'create_',
      PATCH: 'update_',
      PUT: 'set_',
      DELETE: 'clear_',
    };
    for (const tool of writes) {
      const method = tool.routeKey.slice(0, tool.routeKey.indexOf(' '));
      expect(tool.spends, tool.name).toBe(method === 'POST' ? 'create' : 'mutating');
      const theme = tool.name.endsWith('_theme_draft');
      expect(tool.name.startsWith(theme ? 'update_' : (prefixes[method] ?? '?')), tool.name).toBe(
        true,
      );
    }
    expect(
      TOOLS.filter((tool) => tool.access === 'read').every((tool) =>
        tool.routeKey.startsWith('GET '),
      ),
    ).toBe(true);
  });

  it('has eight more writes that only the console assistant makes, each spending the budget it adds to', () => {
    const own = TOOLS.filter((tool) => tool.audience === 'assistant' && tool.access === 'write');
    expect(Object.fromEntries(own.map((tool) => [tool.name, tool.spends]))).toEqual({
      create_domain: 'create',
      create_flow: 'create',
      restore_builtin_scopes: 'create',
      send_actions_email: 'mutating',
      send_password_reset: 'mutating',
      send_verification: 'mutating',
      test_mail_relay: 'mutating',
      verify_domain: 'mutating',
    });
    for (const tool of own) expect(tool.routeKey.startsWith('POST '), tool.name).toBe(true);
  });

  it('gives every tool that writes a budget to spend, and no read one', () => {
    for (const tool of TOOLS) {
      expect(tool.spends !== undefined, tool.name).toBe(tool.access === 'write');
    }
  });

  it('takes the tenant from no tool input', () => {
    for (const tool of TOOLS) {
      const schema = z.toJSONSchema(tool.input, { io: 'input', unrepresentable: 'any' });
      expect(Object.keys(schema.properties ?? {}), tool.name).not.toContain('tenant');
    }
  });

  it('keeps the tools and the withheld routes apart', () => {
    for (const tool of TOOLS) expect(NOT_TOOLS, tool.name).not.toHaveProperty([tool.routeKey]);
  });

  it('offers the six small reads as tools, and keeps the client evaluation withheld', () => {
    const T = '/admin/tenants/:tenant';
    const routes = [
      `GET ${T}`,
      `GET ${T}/subjects/username-policy`,
      `GET ${T}/domains/passkey-impact`,
      `GET ${T}/scopes/:id/impact`,
      `GET ${T}/scopes/builtins`,
      `GET ${T}/clients/:id/installation`,
    ];
    const served = TOOLS.map((tool) => tool.routeKey);
    for (const route of routes) {
      expect(served, route).toContain(route);
      expect(NOT_TOOLS, route).not.toHaveProperty([route]);
    }
    expect(served).not.toContain(`GET ${T}/clients/:id/evaluate`);
    expect(NOT_TOOLS).toHaveProperty([`GET ${T}/clients/:id/evaluate`]);
  });

  it('offers the eleven branding reads as tools, and keeps the asset bytes and the previews withheld', () => {
    const T = '/admin/tenants/:tenant';
    const routes = [
      `GET ${T}/theme`,
      `GET ${T}/theme/versions`,
      `GET ${T}/theme/preview/info`,
      `GET ${T}/theme/stylesheet-hooks`,
      `GET ${T}/mail/branding`,
      `GET ${T}/message-overrides`,
      `GET ${T}/message-catalogue`,
      `GET ${T}/clients/:id/theme`,
      `GET ${T}/clients/:id/theme/versions`,
      `GET ${T}/clients/:id/theme/preview/info`,
      `GET ${T}/clients/:id/mail/branding`,
    ];
    const served = TOOLS.map((tool) => tool.routeKey);
    for (const route of routes) {
      expect(served, route).toContain(route);
      expect(NOT_TOOLS, route).not.toHaveProperty([route]);
    }
    for (const route of [
      `GET ${T}/theme/assets/:assetId/content`,
      `GET ${T}/theme/preview`,
      `GET ${T}/mail/preview`,
      `GET ${T}/clients/:id/theme/preview`,
      `GET ${T}/clients/:id/mail/preview`,
    ]) {
      expect(served, route).not.toContain(route);
      expect(NOT_TOOLS, route).toHaveProperty([route]);
    }
  });

  it('gives long text only to the two theme documents, by name', () => {
    const long = TOOLS.filter((tool) => tool.description.includes('131,072'));
    expect(long.map((tool) => tool.name)).toEqual(['get_client_theme', 'get_theme']);
  });

  it('has no member that holds or says a secret in the answer of any read tool', () => {
    const named = TOOLS.filter((tool) => tool.access === 'read').flatMap((tool) =>
      memberNames(tool.response)
        .filter((name) => /password|secret(?!_expires_at)|hash|private|^token$/u.test(name))
        .map((name) => `${tool.name}.${name}`),
    );
    expect(named).toEqual([]);
  });

  it("answers with the schema the route's own contract declares", () => {
    for (const tool of TOOLS) {
      const route = ADMIN_ROUTES.find(
        (candidate) => `${candidate.method} ${candidate.pattern}` === tool.routeKey,
      );
      // A route that answers 204 declares a void of its own, one per route.
      if (route?.responseSchema instanceof z.ZodVoid) {
        expect(tool.response, tool.name).toBeInstanceOf(z.ZodVoid);
      } else if (tool.name in NARROWED) {
        // A tool that answers less than its route does names what it leaves out.
        const kept = memberNames(tool.response);
        const declared = memberNames(route?.responseSchema);
        expect(
          declared.filter((name) => !kept.includes(name)),
          tool.name,
        ).toEqual(NARROWED[tool.name]);
        expect(
          kept.filter((name) => !declared.includes(name)),
          tool.name,
        ).toEqual([]);
      } else {
        expect(tool.response, tool.name).toBe(route?.responseSchema);
      }
    }
  });
});
