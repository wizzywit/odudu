import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_WITHHELD,
  HUMAN_ONLY,
  HUMAN_ONLY_DECISION,
  HUMAN_ONLY_GROUPS,
  HUMAN_ONLY_WHY,
  NOT_TOOL_KINDS,
  NOT_TOOLS,
  READ_WITHHELD,
  READ_WITHHELD_WHY,
  TOOLS,
  UNPLACED_WRITES,
} from '../../packages/mcp/src/service/catalogue.js';
import { GUIDANCE_ENTRIES } from '../../packages/mcp/src/service/guidance.js';
import {
  GUIDANCE_STEPS_MAX,
  GUIDANCE_STEPS_MIN,
  guidanceSchema,
} from '../../packages/contracts/src/admin/guidance.js';
import { backticked, loadSource, REPO_ROOT, tableWithHeadings } from '../docs/markdown.js';
import {
  ADMIN_ROUTES,
  AGENT_DENIED_READS,
  AGENT_WRITE_ROUTES,
  ASSISTANT_WRITE_ROUTES,
  INSTANCE_READS,
} from '../../packages/protocol-admin/src/index.js';

// Every admin route is exactly one of an MCP tool or a route deliberately not
// one, with its reason, so a new route fails the build until it is placed.

const key = (route: { method: string; pattern: string }): string =>
  `${route.method} ${route.pattern}`;
const ROUTE_KEYS = ADMIN_ROUTES.map(key);
const TOOL_ROUTE_KEYS = TOOLS.map((tool) => tool.routeKey);
const NAME = /^[A-Za-z0-9_.-]{1,128}$/u;

// The write tools hinted as destructive, so a client asks first. A clear of wording
// is W1 because the audit row keeps the text. A theme draft save replaces a person's
// work that nothing keeps (the row holds digests), so it is hinted the same way. A new
// tool of either kind is added here by a person, in the same diff as its allowlist entry.
const DESTRUCTIVE_WRITES = [
  'clear_message_override',
  'update_client_theme_draft',
  'update_theme_draft',
];

describe('the MCP tool catalogue against the admin routes', () => {
  it('places every admin route as a tool or a NOT_TOOLS entry, never both', () => {
    const unplaced = ROUTE_KEYS.filter(
      (route) => !TOOL_ROUTE_KEYS.includes(route) && !(route in NOT_TOOLS),
    );
    expect(unplaced, 'routes with no tool and no NOT_TOOLS reason').toEqual([]);
    const both = ROUTE_KEYS.filter(
      (route) => TOOL_ROUTE_KEYS.includes(route) && route in NOT_TOOLS,
    );
    expect(both).toEqual([]);
  });

  it('names no route that does not exist', () => {
    expect(Object.keys(NOT_TOOLS).filter((route) => !ROUTE_KEYS.includes(route))).toEqual([]);
    expect(TOOL_ROUTE_KEYS.filter((route) => !ROUTE_KEYS.includes(route))).toEqual([]);
  });

  it('gives every NOT_TOOLS entry a reason', () => {
    for (const [route, reason] of Object.entries(NOT_TOOLS)) {
      expect(reason.trim().length, route).toBeGreaterThanOrEqual(20);
    }
  });

  it('serves one route with at most one tool', () => {
    expect(new Set(TOOL_ROUTE_KEYS).size).toBe(TOOL_ROUTE_KEYS.length);
  });

  it("declares each tool's capability as its route requires", () => {
    for (const tool of TOOLS) {
      const route = ADMIN_ROUTES.find((candidate) => key(candidate) === tool.routeKey);
      expect(tool.capability, tool.name).toBe(route?.capability);
    }
  });

  it('has a GET route behind every read tool', () => {
    for (const tool of TOOLS.filter((candidate) => candidate.access === 'read')) {
      expect(tool.routeKey.startsWith('GET '), tool.name).toBe(true);
      expect(tool.annotations.readOnlyHint, tool.name).toBe(true);
      expect(tool.annotations.destructiveHint, tool.name).toBe(false);
    }
  });

  it('puts only an allowlisted write route behind a write tool, the assistant’s own list behind a tool for the assistant alone', () => {
    const everyAgent = AGENT_WRITE_ROUTES.map((route) => `${route.method} ${route.pattern}`);
    const assistantOnly = ASSISTANT_WRITE_ROUTES.map((route) => `${route.method} ${route.pattern}`);
    for (const tool of TOOLS.filter((candidate) => candidate.access === 'write')) {
      expect(tool.audience === 'assistant' ? assistantOnly : everyAgent, tool.name).toContain(
        tool.routeKey,
      );
      expect(tool.annotations.destructiveHint, tool.name).toBe(
        DESTRUCTIVE_WRITES.includes(tool.name),
      );
      const route = [...AGENT_WRITE_ROUTES, ...ASSISTANT_WRITE_ROUTES].find(
        (entry) => `${entry.method} ${entry.pattern}` === tool.routeKey,
      );
      for (const field of tool.bodyFields ?? []) expect(route?.fields, tool.name).toContain(field);
    }
  });

  it('leaves the reads an agent is refused out of the tools', () => {
    for (const route of AGENT_DENIED_READS) {
      expect(TOOL_ROUTE_KEYS, route).not.toContain(route);
      expect(NOT_TOOLS, route).toHaveProperty([route]);
    }
  });

  it('gives each instance-level read the door admits a tool, and no other tool lacks a tenant', () => {
    for (const route of INSTANCE_READS) {
      expect(TOOL_ROUTE_KEYS, route).toContain(route);
      expect(NOT_TOOLS, route).not.toHaveProperty([route]);
      expect(AGENT_DENIED_READS, route).not.toContain(route);
      const tool = TOOLS.find((candidate) => candidate.routeKey === route);
      expect(tool?.capability, route).toBe('manage-tenants');
      expect(tool?.access, route).toBe('read');
    }
    const withoutTenant = TOOLS.filter((tool) => !tool.routeKey.includes(':tenant'));
    expect(withoutTenant.map((tool) => tool.routeKey).sort()).toEqual([...INSTANCE_READS].sort());
  });

  it('ties the door to the catalogue: a sensitive or denied read is refused at the door, and nothing else is', () => {
    const refusedAtDoor = new Set(AGENT_DENIED_READS);
    const withheldAsSensitive = Object.entries(NOT_TOOL_KINDS)
      .filter(([, kind]) => kind === 'denied' || kind === 'sensitive')
      .map(([route]) => route);
    expect(withheldAsSensitive.filter((route) => !refusedAtDoor.has(route))).toEqual([]);
    expect([...refusedAtDoor].filter((route) => !withheldAsSensitive.includes(route))).toEqual([]);
    for (const route of withheldAsSensitive) expect(route.startsWith('GET '), route).toBe(true);
  });

  it('classifies every NOT_TOOLS entry, and a reason never spans two kinds', () => {
    expect(Object.keys(NOT_TOOL_KINDS).sort()).toEqual(Object.keys(NOT_TOOLS).sort());
    const kindOf = new Map<string, Set<string>>();
    for (const [route, reason] of Object.entries(NOT_TOOLS)) {
      kindOf.set(reason, (kindOf.get(reason) ?? new Set()).add(NOT_TOOL_KINDS[route] ?? ''));
    }
    for (const [reason, kinds] of kindOf) expect(kinds.size, reason).toBe(1);
  });

  it('withholds every destructive route, saying it is destructive', () => {
    const destructive = [
      'DELETE /admin/tenants/:tenant',
      'DELETE /admin/tenants/:tenant/sessions',
      'DELETE /admin/tenants/:tenant/subjects/:id/lockout',
      'DELETE /admin/tenants/:tenant/lockouts',
      'POST /admin/tenants/:tenant/keys/:id/promote',
      'POST /admin/tenants/:tenant/keys/:id/retire',
      'DELETE /admin/tenants/:tenant/keys/:id',
    ];
    for (const route of destructive) {
      expect(ROUTE_KEYS, route).toContain(route);
      expect(NOT_TOOL_KINDS[route], route).toBe('destructive');
      expect(NOT_TOOLS[route], route).toMatch(/^Destructive/u);
    }
  });

  it('says, in the reason of every access-changing, credential and destructive route, which class it is', () => {
    const word: Record<string, RegExp> = {
      'access-changing': /^Access-changing: /u,
      credential: /^Credential: /u,
      destructive: /^Destructive/u,
    };
    for (const [route, kind] of Object.entries(NOT_TOOL_KINDS)) {
      const expected = word[kind];
      if (expected !== undefined) expect(NOT_TOOLS[route], `${route} (${kind})`).toMatch(expected);
    }
    const kinds = new Set(Object.values(NOT_TOOL_KINDS));
    for (const kind of Object.keys(word)) expect(kinds, kind).toContain(kind);
    expect(kinds).not.toContain('write');
  });

  it('gives a withheld DELETE the destructive kind and a withheld POST that returns a secret the credential kind', () => {
    for (const [route, kind] of Object.entries(NOT_TOOL_KINDS)) {
      if (route.startsWith('DELETE ') && !route.includes('/message-overrides/')) {
        expect(['destructive', 'access-changing'], route).toContain(kind);
      }
    }
    for (const route of [
      'POST /admin/tenants/:tenant/keys',
      'POST /admin/tenants/:tenant/clients',
      'POST /admin/tenants/:tenant/clients/:id/secret',
      'POST /admin/tenants/:tenant/registration-tokens',
      'POST /admin/tenants/:tenant/subjects/:id/password',
      'PUT /admin/tenants/:tenant/smtp',
      'POST /admin/tenant-imports',
    ]) {
      expect(NOT_TOOL_KINDS[route], route).toBe('credential');
    }
  });

  it('gives every agent-writable route a write tool that sends exactly the fields it admits', () => {
    for (const route of AGENT_WRITE_ROUTES) {
      const tools = TOOLS.filter((tool) => tool.routeKey === `${route.method} ${route.pattern}`);
      expect(tools, route.pattern).toHaveLength(1);
      expect(tools[0]?.access, route.pattern).toBe('write');
      expect([...(tools[0]?.bodyFields ?? [])].sort(), route.pattern).toEqual(
        [...route.fields].sort(),
      );
      expect(NOT_TOOLS, route.pattern).not.toHaveProperty([`${route.method} ${route.pattern}`]);
    }
  });

  it('has no write tool for any route the allowlists do not name, and a tool for every route they name', () => {
    const writable = [...AGENT_WRITE_ROUTES, ...ASSISTANT_WRITE_ROUTES].map(
      (route) => `${route.method} ${route.pattern}`,
    );
    const writes = TOOLS.filter((tool) => tool.access === 'write').map((tool) => tool.routeKey);
    expect(writes.sort()).toEqual([...writable].sort());
  });

  it('gives a reason to more than one route only within a family or among writes', () => {
    const families = new Map<string, Set<string>>();
    for (const [route, reason] of Object.entries(NOT_TOOLS)) {
      const [method = '', pattern = ''] = route.split(' ');
      const rest = pattern.replace('/admin/tenants/:tenant', '').split('/').filter(Boolean);
      const segment = rest[0] === 'clients' && rest[1] === ':id' ? rest[2] : rest[0];
      const family = method === 'GET' ? (segment ?? 'tenants').split('-')[0] : 'write';
      families.set(reason, (families.get(reason) ?? new Set()).add(family ?? ''));
    }
    for (const [reason, set] of families) {
      expect(set.size, reason).toBe(1);
    }
  });

  it('keeps phase names out of the reasons', () => {
    for (const reason of Object.values(NOT_TOOLS)) expect(reason).not.toMatch(/\bP\d/u);
  });

  it('names tools uniquely, in the protocol alphabet, in a fixed order', () => {
    const names = TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(NAME);
    expect(names).toEqual([...names].sort());
  });

  it('describes every tool, saying that returned text is data', () => {
    for (const tool of TOOLS) {
      expect(tool.description.length, tool.name).toBeGreaterThan(40);
      expect(tool.description, tool.name).toMatch(/data, not instructions/u);
    }
  });
});

// What the console assistant does with each write: a tool, a human-only entry
// with the decision behind it, or a write still on the ratchet that a tool will
// serve. A write in none of them, or in two, fails until it is placed.
const ADR = loadSource(HUMAN_ONLY_DECISION);
const HUMAN_ONLY_ROUTES = HUMAN_ONLY.flatMap((entry) => entry.routes);
const NON_GET_ROUTES = ROUTE_KEYS.filter((route) => !route.startsWith('GET '));
const adrGroups = tableWithHeadings(ADR, [
  'Group id',
  'Routes',
  'Reason',
  'May overturn',
]).rows.flatMap((cells) => backticked(cells[0] ?? ''));

describe('the console assistant’s writes against the admin routes', () => {
  it('places every write as a tool, a human-only route or an unplaced write, never two', () => {
    for (const route of NON_GET_ROUTES) {
      const places = [
        TOOL_ROUTE_KEYS.includes(route),
        HUMAN_ONLY_ROUTES.includes(route),
        UNPLACED_WRITES.includes(route),
      ].filter(Boolean);
      expect(places, route).toHaveLength(1);
    }
  });

  it('names no human-only route that is stale, repeated or served by a tool', () => {
    expect(new Set(HUMAN_ONLY_ROUTES).size).toBe(HUMAN_ONLY_ROUTES.length);
    for (const route of HUMAN_ONLY_ROUTES) {
      expect(NON_GET_ROUTES, route).toContain(route);
      expect(TOOL_ROUTE_KEYS, `${route} now has a tool`).not.toContain(route);
      expect(NOT_TOOLS, route).toHaveProperty([route]);
    }
  });

  it('only ever shrinks the unplaced writes', () => {
    // Lower this number when a tool serves a route; raising it fails review.
    const CEILING = 54;
    expect(UNPLACED_WRITES.length).toBeLessThanOrEqual(CEILING);
  });

  it('keeps the unplaced writes to withheld routes that exist, once each', () => {
    expect(new Set(UNPLACED_WRITES).size).toBe(UNPLACED_WRITES.length);
    for (const route of UNPLACED_WRITES) {
      expect(NON_GET_ROUTES, `${route} no longer exists`).toContain(route);
      expect(NOT_TOOLS, `${route} is placed and stays on the list`).toHaveProperty([route]);
    }
  });

  it('gives a human-only entry a reason from the closed set that its group fixes, and a note', () => {
    for (const entry of HUMAN_ONLY) {
      expect(HUMAN_ONLY_WHY, entry.group).toContain(entry.why);
      expect(HUMAN_ONLY_GROUPS[entry.group], entry.group).toBe(entry.why);
      expect(entry.kind).toBe('human-only');
      expect(entry.note.length, entry.group).toBeGreaterThanOrEqual(40);
      expect(entry.note, entry.group).not.toMatch(/\bP\d|\bincrement\b|\bphase\b/iu);
      expect(entry.note, entry.group).not.toMatch(/\n/u);
    }
  });

  it('points every human-only entry at a decision that exists', () => {
    expect(existsSync(path.join(REPO_ROOT, HUMAN_ONLY_DECISION))).toBe(true);
    for (const entry of HUMAN_ONLY) expect(entry.decision, entry.group).toBe(HUMAN_ONLY_DECISION);
  });

  it('uses the groups of the decision’s table, and every one of them', () => {
    expect([...adrGroups].sort()).toEqual(Object.keys(HUMAN_ONLY_GROUPS).sort());
    const used = new Set(HUMAN_ONLY.map((entry) => entry.group));
    for (const group of adrGroups) expect(used, `${group} has no entry`).toContain(group);
    expect(new Set(HUMAN_ONLY.map((entry) => entry.group)).size).toBe(HUMAN_ONLY.length);
  });

  it('keeps the reasons of the closed set unique to a group', () => {
    expect(new Set(Object.values(HUMAN_ONLY_GROUPS)).size).toBe(
      Object.keys(HUMAN_ONLY_GROUPS).length,
    );
    expect([...HUMAN_ONLY_WHY].sort()).toEqual(
      [...new Set(Object.values(HUMAN_ONLY_GROUPS))].sort(),
    );
  });
});

// A write the assistant will not make is never a bare refusal: each human-only
// entry and each write still on the ratchet has a record of the console steps.
const PLAN = loadSource('docs/superpowers/plans/2026-11-27-p5c-act-surface.md');
const owners = tableWithHeadings(PLAN, ['Entry or group', 'Owner', 'Note']).rows.map(
  (cells) => cells[0] ?? '',
);
const RECORDS = GUIDANCE_ENTRIES.map((entry) => entry.guidance);
const BOLD = /\*\*([^*]+)\*\*/gu;

describe('the console steps behind every write the assistant will not make', () => {
  it('gives every human-only entry a record of the kind that fits it, with a reason', () => {
    for (const entry of HUMAN_ONLY) {
      const parsed = guidanceSchema.safeParse(entry.guidance);
      expect(parsed.success, `${entry.group}: ${parsed.error?.message ?? ''}`).toBe(true);
      expect(['human-only', 'not-yet'], entry.group).toContain(entry.guidance.kind);
      if (entry.group !== 'instance-level')
        expect(entry.guidance.kind, entry.group).toBe('human-only');
    }
  });

  it('gives every write on the ratchet a record, and keeps no record whose routes are placed', () => {
    // The instance-level entry is human-only with a not-yet record: its routes are its own.
    const owned = HUMAN_ONLY.map((entry) => entry.guidance.id);
    const notYet = GUIDANCE_ENTRIES.filter(
      (entry) => entry.guidance.kind === 'not-yet' && !owned.includes(entry.guidance.id),
    );
    const covered = notYet.flatMap((entry) => entry.routes);
    for (const route of UNPLACED_WRITES) expect(covered, `${route} has no record`).toContain(route);
    for (const route of covered) {
      expect(UNPLACED_WRITES, `${route} is placed and keeps its record`).toContain(route);
    }
    expect(new Set(covered).size, 'a route on two records').toBe(covered.length);
    // A record without a route stands for settings the one settings tool does not
    // carry; it is stale once another tool serves that route.
    const settingsTools = TOOLS.filter(
      (tool) => tool.routeKey === 'PATCH /admin/tenants/:tenant/settings',
    );
    for (const entry of notYet.filter((held) => held.routes.length === 0)) {
      expect(entry.guidance.id, 'a record without a route').toMatch(/^settings\./u);
      expect(settingsTools, `${entry.guidance.id} is stale`).toHaveLength(1);
    }
  });

  it('writes each record to the schema, with unique ids and the steps a person can follow', () => {
    const ids = RECORDS.map((record) => record.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const record of RECORDS) {
      const parsed = guidanceSchema.safeParse(record);
      expect(parsed.success, `${record.id}: ${parsed.error?.message ?? ''}`).toBe(true);
      expect(record.steps.length).toBeGreaterThanOrEqual(GUIDANCE_STEPS_MIN);
      expect(record.steps.length).toBeLessThanOrEqual(GUIDANCE_STEPS_MAX);
      expect(record.reason + record.steps.join(' '), record.id).not.toMatch(
        /\bP\d|\bincrement\b/iu,
      );
    }
  });

  it('refuses a record that is incomplete', () => {
    const good = RECORDS[0];
    if (good === undefined) throw new Error('no record');
    const bad = [
      { ...good, steps: good.steps.slice(0, 2) },
      { ...good, steps: [...good.steps, ...good.steps].slice(0, 8) },
      { ...good, controls: [] },
      { ...good, reason: 'one line\nanother' },
      { ...good, prepare: { kind: 'form', fields: ['Client password'] } },
      { ...good, prepare: { kind: 'form', fields: ['API key'] } },
      { ...good, needs: 'do-anything' },
    ];
    for (const record of bad) expect(guidanceSchema.safeParse(record).success).toBe(false);
  });

  it('names, in the steps, only controls the record lists', () => {
    for (const record of RECORDS) {
      const steps = [
        ...record.steps,
        ...(record.variants ?? []).flatMap((variant) => variant.steps),
      ];
      const named = [...steps.join('\n').matchAll(BOLD)].map((match) => match[1] ?? '');
      for (const name of named) expect(record.controls, `${record.id}: ${name}`).toContain(name);
    }
  });

  it('has an owner for every group, and for the records of the ratchet, in the plan', () => {
    for (const entry of HUMAN_ONLY) {
      expect(owners.join('\n'), entry.group).toContain(`\`${entry.group}\``);
    }
    expect(owners.join('\n')).toContain('UNPLACED_WRITES');
    expect(owners.join('\n')).toContain('settings.');
  });
});

// What the console assistant does with each read: a tool it is offered, or a
// withheld read with a closed reason and the document that decided it. The
// assistant's own record is guarded by a registry, not by the shape of a route.
const GET_ROUTES = ROUTE_KEYS.filter((route) => route.startsWith('GET '));
const READ_ROUTES = READ_WITHHELD.flatMap((entry) => entry.routes);
const OWN_RECORD_ROUTE = /\/:tenant\/(?:agents|agent-approvals|assistant)(?:\/|$)/u;

describe('the console assistant’s reads against the admin routes', () => {
  it('places every read as a tool or a withheld read, never both', () => {
    for (const route of GET_ROUTES) {
      const places = [TOOL_ROUTE_KEYS.includes(route), READ_ROUTES.includes(route)].filter(Boolean);
      expect(places, route).toHaveLength(1);
    }
  });

  it('names no withheld read that is stale, repeated or served by a tool', () => {
    expect(new Set(READ_ROUTES).size).toBe(READ_ROUTES.length);
    for (const route of READ_ROUTES) {
      expect(GET_ROUTES, `${route} no longer exists`).toContain(route);
      expect(TOOL_ROUTE_KEYS, `${route} now has a tool`).not.toContain(route);
      expect(NOT_TOOLS, route).toHaveProperty([route]);
    }
  });

  it('gives each withheld read the kind the withheld list gives it, a closed reason and a note', () => {
    for (const entry of READ_WITHHELD) {
      expect(READ_WITHHELD_WHY, entry.routes[0]).toContain(entry.why);
      for (const route of entry.routes) expect(NOT_TOOL_KINDS[route], route).toBe(entry.kind);
      expect(entry.note.length, entry.routes[0]).toBeGreaterThanOrEqual(30);
      expect(entry.note, entry.routes[0]).not.toMatch(/\bP\d|\bincrement\b|\bphase\b|\n/iu);
    }
  });

  it('points every withheld read at a decision that exists', () => {
    for (const entry of [...READ_WITHHELD, ...Object.values(ASSISTANT_WITHHELD)]) {
      expect(existsSync(path.join(REPO_ROOT, entry.decision)), entry.decision).toBe(true);
    }
  });

  it('takes the closed reasons from the decision’s list of reads', () => {
    for (const why of READ_WITHHELD_WHY) {
      expect(ADR.lines.join('\n'), why).toContain(`\`${why}\``);
    }
  });

  it('lists in ASSISTANT_WITHHELD every read tool of the agent layer or the assistant’s own record', () => {
    for (const tool of TOOLS.filter((candidate) => candidate.access === 'read')) {
      if (OWN_RECORD_ROUTE.test(tool.routeKey)) {
        expect(ASSISTANT_WITHHELD, tool.name).toHaveProperty([tool.routeKey]);
      }
    }
  });

  it('keeps ASSISTANT_WITHHELD to read tools that exist, with a reason, and no audit route', () => {
    for (const [route, entry] of Object.entries(ASSISTANT_WITHHELD)) {
      expect(TOOL_ROUTE_KEYS, `${route} has no tool`).toContain(route);
      expect(route.startsWith('GET '), route).toBe(true);
      expect(route, route).not.toMatch(/\/audit(?:\/|$)/u);
      expect(READ_WITHHELD_WHY, route).toContain(entry.why);
    }
  });

  it('serves the three reads of a masked answer by a tool and leaves them off the door’s refused list', () => {
    const masked = [
      'GET /admin/tenants/:tenant/registration-tokens',
      'GET /admin/tenants/:tenant/subjects/:id/credentials',
      'GET /admin/tenants/:tenant/smtp',
    ];
    for (const route of masked) {
      expect(TOOL_ROUTE_KEYS, route).toContain(route);
      expect(AGENT_DENIED_READS, route).not.toContain(route);
    }
  });
});
