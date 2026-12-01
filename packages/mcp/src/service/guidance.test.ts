import { HOWTO_ITEMS_MAX } from '@odudu/contracts/admin';
import { describe, expect, it } from 'vitest';
import {
  GUIDANCE,
  guidanceExists,
  guidanceFor,
  howtoItems,
  variantOf,
  type Guidance,
} from '#/service/guidance';
import { route as R } from '#/service/route-key';

const ids = (records: readonly Guidance[]): string[] => records.map((record) => record.id);

describe('guidanceFor', () => {
  it('finds a record by its id, by a route in either form and by words', () => {
    expect(ids(guidanceFor({ id: 'sessions.end-all' }))).toEqual(['sessions.end-all']);
    expect(ids(guidanceFor({ operation: R('DELETE', '/sessions') }))).toEqual(['sessions.end-all']);
    expect(ids(guidanceFor({ operation: 'DELETE /sessions' }))).toEqual(['sessions.end-all']);
    expect(guidanceFor({ topic: 'end every session' })[0]?.id).toBe('sessions.end-all');
  });

  it('answers the task a person names with the record that holds its steps', () => {
    expect(guidanceFor({ topic: 'delete a group' })[0]?.id).toBe('groups.change');
    expect(guidanceFor({ topic: 'end a person’s sessions' })[0]?.id).toBe('sessions.end-person');
    expect(guidanceFor({ topic: 'change the password policy' })[0]?.id).toBe(
      'settings.password-policy',
    );
    expect(guidanceFor({ topic: 'delete a role' })[0]?.id).toBe('roles.change');
    expect(guidanceFor({ topic: 'set the mail relay password' })[0]?.id).toBe(
      'mail.relay-password',
    );
  });

  it('finds nothing for a topic that names nothing it holds, an unknown id or no words', () => {
    expect(guidanceFor({ topic: 'book a holiday in Lisbon' })).toEqual([]);
    expect(guidanceFor({ topic: 'delete the moon' })).toEqual([]);
    expect(guidanceFor({ topic: 'the of a' })).toEqual([]);
    expect(guidanceFor({ id: 'no.such' })).toEqual([]);
    expect(guidanceFor({ operation: 'DELETE /no/such/route' })).toEqual([]);
    expect(guidanceFor({})).toEqual([]);
  });

  it('returns at most five records, each once, whatever the query asks', () => {
    const broad = guidanceFor({ topic: 'delete', id: 'sessions.end-all' });
    expect(broad.length).toBeLessThanOrEqual(HOWTO_ITEMS_MAX);
    expect(new Set(ids(broad)).size).toBe(broad.length);
    expect(broad[0]?.id).toBe('sessions.end-all');
  });

  it('knows every record by its id', () => {
    for (const record of GUIDANCE) expect(guidanceExists(record.id), record.id).toBe(true);
    expect(guidanceExists('no.such')).toBe(false);
  });

  it('finds every record by the first topic it lists', () => {
    for (const record of GUIDANCE) {
      const topic = record.topics[0] ?? '';
      expect(ids(guidanceFor({ topic })), `${record.id}: ${topic}`).toContain(record.id);
    }
  });
});

const BASE: Guidance = {
  id: 'example.change',
  kind: 'not-yet',
  area: 'Example',
  path: '/settings',
  controls: ['Settings'],
  steps: ['Open **Settings**.', 'Change it.', 'Save it.'],
  needs: 'manage-tenant',
  prepare: { kind: 'none' },
  reason: 'The assistant does not make this change yet.',
  topics: ['change the example'],
  variants: [
    { when: 'act-off', steps: ['Ask for Act.', 'Wait.', 'Approve.'] },
    { when: 'cross-tenant', steps: ['Open the tenant.', 'Open Settings.', 'Change it.'] },
  ],
};

describe('which variant a person is given', () => {
  const holds = new Set(['manage-tenant']);

  it('is the missing capability first, since no other steps help', () => {
    expect(
      variantOf(BASE, { holds: new Set(['view-audit']), mode: 'ask', crossTenant: true }),
    ).toBe('own-capability');
  });

  it('is cross-tenant for a conversation in another tenant that can only read', () => {
    expect(variantOf(BASE, { holds, mode: 'ask', crossTenant: true })).toBe('cross-tenant');
  });

  it('is act-off when the conversation reads only', () => {
    expect(variantOf(BASE, { holds, mode: 'ask', crossTenant: false })).toBe('act-off');
  });

  it('is none for a conversation that may act and a person who holds the capability', () => {
    expect(variantOf(BASE, { holds, mode: 'act', crossTenant: false })).toBeUndefined();
    expect(variantOf(BASE, { holds, mode: 'act', crossTenant: true })).toBeUndefined();
  });

  it('names a variant the record has no steps for only when the person lacks the capability', () => {
    const plain = { ...BASE, variants: undefined };
    expect(variantOf(plain, { holds, mode: 'ask', crossTenant: true })).toBeUndefined();
    expect(variantOf(plain, { holds: new Set(), mode: 'ask', crossTenant: false })).toBe(
      'own-capability',
    );
  });

  it('is none when the server cannot say what the person holds', () => {
    expect(variantOf(BASE, { mode: 'act', crossTenant: false })).toBeUndefined();
  });

  it('is chosen on the server for each record of an answer', () => {
    const items = howtoItems(
      { id: 'sessions.end-all' },
      { holds: new Set(['view-audit']), mode: 'act', crossTenant: false },
    );
    expect(items[0]?.variant).toBe('own-capability');
    const held = howtoItems(
      { id: 'sessions.end-all' },
      { holds: new Set(['manage-sessions']), mode: 'act', crossTenant: false },
    );
    expect(held[0]).not.toHaveProperty('variant');
  });
});
