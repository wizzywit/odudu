import { SYSTEM_TENANT_ID } from '@odudu/domain-tenant';
import { describe, expect, it } from 'vitest';
import { readToolOffered } from '#/assistant-chat';

const home = { tenantId: '0199aa00-0000-7000-8000-0000000000aa' } as const;
const system = { tenantId: SYSTEM_TENANT_ID } as const;
const away = { tenantId: SYSTEM_TENANT_ID, target: { id: home.tenantId, name: 'acme' } } as const;

// The caller types are wider than what the lookup reads, which is the tenant and the target.
const asCaller = (caller: object) => caller as Parameters<typeof readToolOffered>[0];

describe('the tool the chat bridge will run for a name', () => {
  it('finds a read the model was offered', () => {
    expect(readToolOffered(asCaller(home), 'list_clients')?.name).toBe('list_clients');
    expect(readToolOffered(asCaller(home), 'list_subject_credentials')?.access).toBe('read');
  });

  it('finds the audit reads, which are offered minus the assistant’s own record', () => {
    expect(readToolOffered(asCaller(home), 'list_audit')?.name).toBe('list_audit');
  });

  it('refuses a write by name, and a name that is no tool', () => {
    expect(readToolOffered(asCaller(home), 'update_client')).toBeUndefined();
    expect(readToolOffered(asCaller(home), 'list_assistant_conversations')).toBeUndefined();
    expect(readToolOffered(asCaller(home), 'constructor')).toBeUndefined();
  });

  it('refuses a read that spans tenants unless the caller is in the system tenant, acting at home', () => {
    expect(readToolOffered(asCaller(home), 'list_tenants')).toBeUndefined();
    expect(readToolOffered(asCaller(away), 'list_tenants')).toBeUndefined();
    expect(readToolOffered(asCaller(system), 'list_tenants')?.name).toBe('list_tenants');
  });
});
