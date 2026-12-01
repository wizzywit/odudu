import { describe, expect, it } from 'vitest';
import { isOwnRecord, type OwnRecordWorld } from '#/service/own-record';

const ME = '00000000-0000-4000-8000-0000000000a1';
const INSTANCE = '00000000-0000-4000-8000-0000000000b1';
const PERSON = '00000000-0000-4000-8000-0000000000c1';
const OTHER_CLIENT = '00000000-0000-4000-8000-0000000000d1';

const world: OwnRecordWorld = {
  assistantClientIds: new Set([ME]),
  instanceSubjectIds: new Set([INSTANCE]),
};

const row = (over: Partial<Parameters<typeof isOwnRecord>[0]>) => ({
  action: 'login.password',
  actorClientId: null,
  actorSubjectId: PERSON,
  detail: {},
  ...over,
});

describe('isOwnRecord', () => {
  it('holds a row the assistant client acted in', () => {
    expect(isOwnRecord(row({ actorClientId: ME }), world)).toBe(true);
  });

  it('holds a row an agent instance of the assistant acted as', () => {
    expect(isOwnRecord(row({ actorSubjectId: INSTANCE }), world)).toBe(true);
  });

  it('holds every assistant action, whoever recorded it', () => {
    expect(isOwnRecord(row({ action: 'assistant.turn' }), world)).toBe(true);
    expect(isOwnRecord(row({ action: 'assistant.text_read' }), world)).toBe(true);
  });

  it('holds a row whose detail names the assistant client', () => {
    expect(isOwnRecord(row({ detail: { agent_client: ME } }), world)).toBe(true);
  });

  it('leaves a person, another client and a row with no client alone', () => {
    expect(isOwnRecord(row({}), world)).toBe(false);
    expect(isOwnRecord(row({ actorClientId: OTHER_CLIENT }), world)).toBe(false);
    expect(isOwnRecord(row({ actorSubjectId: null, detail: { agent_client: 3 } }), world)).toBe(
      false,
    );
    expect(
      isOwnRecord(row({ action: 'agent.tool_call', detail: { tool: 'assistant' } }), world),
    ).toBe(false);
  });
});
