import { ASSISTANT_WITHHELD, TOOLS, type RegisteredTool } from '@odudu/mcp';
import { describe, expect, it } from 'vitest';
import { assistantTools, assistantWriteTools, offeredTo, toolsFor } from '#/service/tool-set';

describe('assistantTools', () => {
  it('keeps the reads, the audit reads among them', () => {
    const names = assistantTools(TOOLS).map((tool) => tool.name);
    expect(names).toContain('list_clients');
    expect(names).toContain('list_audit');
    expect(names).toContain('count_audit');
    const reads = TOOLS.filter((tool) => tool.access === 'read');
    expect(names.sort()).toEqual(
      reads
        .filter((tool) => !Object.hasOwn(ASSISTANT_WITHHELD, tool.routeKey))
        .map((tool) => tool.name)
        .sort(),
    );
  });

  it('offers the three reads that were once withheld', () => {
    const names = assistantTools(TOOLS).map((tool) => tool.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'list_registration_tokens',
        'list_subject_credentials',
        'get_smtp_status',
      ]),
    );
  });

  it('drops a read the registry withholds, whatever its route', () => {
    const route = 'GET /admin/tenants/:tenant/widgets';
    const tool = { name: 'x', access: 'read', routeKey: route } as RegisteredTool;
    expect(assistantTools([tool])).toEqual([tool]);
    const withheld = { [route]: { why: 'injection-surface', decision: 'x' } };
    expect(assistantTools([tool], withheld)).toEqual([]);
  });
});

describe('offeredTo', () => {
  const names = (held: ReadonlySet<string> | null) =>
    offeredTo(assistantTools(TOOLS), held).map((tool) => tool.name);

  it('offers the audit reads to a person who holds view-audit, and to nobody else', () => {
    expect(names(new Set(['view-audit']))).toEqual(
      expect.arrayContaining(['list_audit', 'count_audit']),
    );
    expect(names(new Set(['manage-clients']))).not.toContain('list_audit');
    expect(names(new Set(['manage-clients']))).not.toContain('count_audit');
    expect(names(new Set())).toContain('list_clients');
    expect(names(new Set())).toContain('list_subjects');
  });

  it('judges nothing when what the person holds is not known', () => {
    expect(names(null)).toContain('list_audit');
  });

  it('offers the audit reads to a holder in Act as it does in Ask', () => {
    const held = new Set(['view-audit', 'manage-clients']);
    const offered = offeredTo([...assistantTools(TOOLS), ...assistantWriteTools(TOOLS)], held);
    expect(offered.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(['list_audit', 'count_audit']),
    );
  });
});

describe('assistantWriteTools', () => {
  it('are the twelve changes, and no read among them', () => {
    const tools = assistantWriteTools(TOOLS);
    expect(tools).toHaveLength(12);
    expect(tools.every((tool) => tool.access === 'write')).toBe(true);
    expect(assistantTools(TOOLS).some((tool) => tools.includes(tool))).toBe(false);
  });

  it('leave out a write that is not among the twelve', () => {
    const stray = {
      name: 'delete_client',
      access: 'write',
      routeKey: 'DELETE /x',
    } as RegisteredTool;
    expect(assistantWriteTools([stray])).toEqual([]);
  });
});

describe('toolsFor', () => {
  const home = { tenantId: 'h' };
  const away = { tenantId: 'h', target: { id: 'x', name: 'x' } };

  it('offers every tool in the administrator’s own tenant', () => {
    expect(toolsFor(TOOLS, home, true)).toBe(TOOLS);
  });

  it('leaves out the instance-wide reads in another tenant, which name no tenant in their path', () => {
    const offered = toolsFor(assistantTools(TOOLS), away, true).map((tool) => tool.name);
    expect(offered).not.toContain('list_tenants');
    expect(offered).not.toContain('count_tenants');
    expect(offered).toContain('list_clients');
    expect(toolsFor(TOOLS, away, true).every((tool) => tool.routeKey.includes('/:tenant'))).toBe(
      true,
    );
  });
});

describe('toolsFor outside the system tenant', () => {
  const home = { tenantId: 'h' };

  it('leaves out the instance-wide reads, which the admin door refuses there', () => {
    const offered = toolsFor(assistantTools(TOOLS), home, false).map((tool) => tool.name);
    expect(offered).not.toContain('list_tenants');
    expect(offered).not.toContain('count_tenants');
    expect(offered).toContain('list_clients');
    expect(toolsFor(assistantTools(TOOLS), home, true).map((tool) => tool.name)).toContain(
      'list_tenants',
    );
  });
});

describe('the tools and the tenant', () => {
  it('no tool takes an argument that names a tenant, so the model never chooses one', () => {
    const named = TOOLS.flatMap((tool) => {
      const shape = (tool.input as { shape?: Record<string, unknown> }).shape;
      return Object.keys(shape ?? {})
        .filter((key) => /tenant/iu.test(key))
        .map((key) => `${tool.name}.${key}`);
    });
    expect(named).toEqual([]);
  });
});
