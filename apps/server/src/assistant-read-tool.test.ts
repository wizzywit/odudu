import { SYSTEM_TENANT_ID } from '@odudu/domain-tenant';
import { describe, expect, it } from 'vitest';
import { readToolOffered } from '#/assistant-chat';

const home = { tenantId: '0199aa00-0000-7000-8000-0000000000aa' } as const;
const system = { tenantId: SYSTEM_TENANT_ID } as const;
const away = { tenantId: SYSTEM_TENANT_ID, target: { id: home.tenantId, name: 'acme' } } as const;
const ALL = new Set(['view-audit', 'manage-clients', 'view-users']);

// The caller types are wider than what the lookup reads, which is the tenant and the target.
const asCaller = (caller: object) => caller as Parameters<typeof readToolOffered>[0];

describe('the tool the chat bridge will run for a name', () => {
  it('finds a read the model was offered', () => {
    expect(readToolOffered(asCaller(home), 'list_clients', ALL)?.name).toBe('list_clients');
    expect(readToolOffered(asCaller(home), 'list_subject_credentials', ALL)?.access).toBe('read');
  });

  it('runs the audit reads for a person who holds view-audit', () => {
    expect(readToolOffered(asCaller(home), 'list_audit', ALL)?.name).toBe('list_audit');
    expect(readToolOffered(asCaller(home), 'count_audit', ALL)?.name).toBe('count_audit');
  });

  it('refuses the audit reads by name for a person without view-audit, and still runs the rest', () => {
    const held = new Set(['manage-clients']);
    expect(readToolOffered(asCaller(home), 'list_audit', held)).toBeUndefined();
    expect(readToolOffered(asCaller(home), 'count_audit', held)).toBeUndefined();
    expect(readToolOffered(asCaller(home), 'list_clients', held)?.name).toBe('list_clients');
  });

  it('refuses a write by name, and a name that is no tool', () => {
    expect(readToolOffered(asCaller(home), 'update_client', ALL)).toBeUndefined();
    expect(readToolOffered(asCaller(home), 'list_assistant_conversations', ALL)).toBeUndefined();
    expect(readToolOffered(asCaller(home), 'constructor', ALL)).toBeUndefined();
  });

  it('refuses a read that spans tenants unless the caller is in the system tenant, acting at home', () => {
    expect(readToolOffered(asCaller(home), 'list_tenants', ALL)).toBeUndefined();
    expect(readToolOffered(asCaller(away), 'list_tenants', ALL)).toBeUndefined();
    expect(readToolOffered(asCaller(system), 'list_tenants', ALL)?.name).toBe('list_tenants');
  });
});
