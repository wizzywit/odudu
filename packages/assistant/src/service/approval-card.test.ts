import { CARD_FIELD_MAX, SET_DIFF_MAX, SET_DIFF_NAME_MAX } from '@odudu/contracts/admin';
import { TOOLS } from '@odudu/mcp';
import { describe, expect, it } from 'vitest';
import {
  afterOf,
  oversizeField,
  beforeOf,
  changedFields,
  confirmTextOf,
  cursorOf,
  diffMoved,
  diffOf,
  factsMoved,
  followStepOf,
  refusalOf,
  readStepOf,
  removesTarget,
  replacesState,
  setDiff,
  stateMoved,
  targetOf,
  tierOfTool,
  titleOf,
  WRITE_PLANS,
  writeToolNames,
} from '#/service/approval-card';
import { approvalPolicy } from '#/service/approval-policy';

const ID = '0192a0a0-0000-7000-8000-0000000000a1';

const byName = (name: string) => {
  const tool = TOOLS.find((entry) => entry.name === name);
  if (tool === undefined) throw new Error(`no tool ${name}`);
  return tool;
};

describe('the writes the assistant may propose', () => {
  it('are exactly the catalogue’s writes, each with a plan and a read that exists', () => {
    const writes = TOOLS.filter((tool) => tool.access === 'write').map((tool) => tool.name);
    expect([...writeToolNames()].sort()).toEqual([...writes].sort());
    expect(writes).toHaveLength(20);
    for (const [name, plan] of Object.entries(WRITE_PLANS)) {
      if (plan.read === undefined) continue;
      const read = TOOLS.find((tool) => tool.name === plan.read?.tool);
      expect(read?.access, `${name} reads with ${plan.read.tool}`).toBe('read');
    }
  });

  it('read with an input the read tool accepts', () => {
    const inputs: Record<string, Record<string, unknown>> = {
      update_client_metadata: { id: ID, if_match: '"x"', name: 'New' },
      update_scope_metadata: { id: ID, if_match: '"x"', description: 'd' },
      update_role_description: { id: ID, if_match: '"x"', description: 'd' },
      update_group_description: { id: ID, if_match: '"x"', description: 'd' },
      update_tenant_text_settings: { if_match: '"x"', display_name: 'Acme' },
      set_message_override: { locale: 'fr', key: 'login.title', message: 'Salut' },
      clear_message_override: { locale: 'fr', key: 'login.title', if_match: '"x"' },
      update_theme_draft: { if_match: '"x"', stylesheet: 'a{}' },
      update_client_theme_draft: { id: ID, if_match: '"x"', stylesheet: 'a{}' },
      verify_domain: { id: ID },
      send_verification: { idempotency_key: 'k', id: ID },
      send_password_reset: { idempotency_key: 'k', id: ID },
      send_actions_email: { idempotency_key: 'k', id: ID, actions: ['update-password'] },
      restore_builtin_scopes: { idempotency_key: 'k' },
      test_mail_relay: {},
    };
    for (const [name, input] of Object.entries(inputs)) {
      const step = readStepOf(name, input);
      const read = TOOLS.find((tool) => tool.name === step?.tool);
      expect(read, name).toBeDefined();
      const parsed = read?.input.safeParse(step?.args);
      expect(parsed?.success, `${name}: ${JSON.stringify(parsed)}`).toBe(true);
    }
  });
});

describe('the card of a change', () => {
  it('names only the fields the call changes, after from the call and before from the read', () => {
    const tool = byName('update_client_metadata');
    const input = { id: ID, if_match: '"x"', name: 'Renamed' };
    const names = changedFields(tool, input);
    expect(names).toEqual(['name']);
    expect(afterOf('update_client_metadata', names, input)).toEqual({ name: 'Renamed' });
    expect(
      beforeOf('update_client_metadata', names, input, { name: 'Old', description: 'x' }),
    ).toEqual({ name: 'Old' });
    expect(titleOf('update_client_metadata')).not.toHaveLength(0);
    expect(targetOf('update_client_metadata', input, { name: 'Old' })).toEqual({
      type: 'client',
      id: ID,
      name: 'Old',
    });
  });

  it('has no before for a create and no after for a removal', () => {
    const input = { idempotency_key: 'k', name: 'auditors' };
    expect(beforeOf('create_group', ['name'], input, undefined)).toBeNull();
    expect(afterOf('create_group', ['name'], input)).toEqual({ name: 'auditors' });
    const clear = { locale: 'fr', key: 'login.title', if_match: '"x"' };
    expect(afterOf('clear_message_override', [], clear)).toBeNull();
  });

  it('reads a message override out of a page, and says when the page does not hold it', () => {
    const input = { locale: 'fr', key: 'login.title', message: 'Salut' };
    const page = [
      { locale: 'fr', key: 'a', message: 'x' },
      { locale: 'fr', key: 'login.title', message: 'Bonjour' },
    ];
    expect(beforeOf('set_message_override', ['message'], input, page)).toEqual({
      message: 'Bonjour',
    });
    expect(beforeOf('set_message_override', ['message'], input, [])).toBeNull();
    expect(cursorOf('set_message_override', { next_cursor: 'n' })).toBe('n');
    expect(cursorOf('update_client_metadata', { next_cursor: 'n' })).toBeUndefined();
  });

  it('reads the draft of a theme, else the published one', () => {
    const input = { if_match: '"x"', stylesheet: 'b{}', tokens: { a: 1 } };
    const view = { draft: null, published: { body: { stylesheet: 'a{}', tokens: { a: 0 } } } };
    expect(beforeOf('update_theme_draft', ['tokens', 'stylesheet'], input, view)).toEqual({
      tokens: '{"a":0}',
      stylesheet: 'a{}',
    });
    const drafted = { draft: { stylesheet: 'c{}' }, published: view.published };
    expect(beforeOf('update_theme_draft', ['stylesheet'], input, drafted)).toEqual({
      stylesheet: 'c{}',
    });
  });

  it('names the field whose value would not fit the card whole, and never cuts one', () => {
    const big = { if_match: '"x"', stylesheet: 'a'.repeat(128 * 1024), tokens: { a: 1 } };
    expect(oversizeField(['stylesheet', 'tokens'], big)).toBe('stylesheet');
    const templates = { if_match: '"x"', templates: { 'sign-in': 'b'.repeat(64 * 1024) } };
    expect(oversizeField(['templates'], templates)).toBe('templates');
    const exact = { description: 'x'.repeat(CARD_FIELD_MAX) };
    expect(oversizeField(['description'], exact)).toBeUndefined();
    const after = afterOf('update_role_description', ['description'], exact);
    expect(after?.description).toBe(exact.description);
    expect(oversizeField(['description'], { description: 'x'.repeat(CARD_FIELD_MAX + 1) })).toBe(
      'description',
    );
  });

  it('shows a value that is within the cap whole, with nothing added', () => {
    const after = afterOf('update_role_description', ['description'], { description: 'short' });
    expect(after).toEqual({ description: 'short' });
  });

  it('answers undefined for a read that does not look like the tool’s answer', () => {
    expect(
      beforeOf('update_client_metadata', ['name'], { id: 'c' }, 'not an object'),
    ).toBeUndefined();
  });
});

const REREAD = [
  'restore_builtin_scopes',
  'send_verification',
  'send_password_reset',
  'send_actions_email',
  'test_mail_relay',
];

describe('the tier of every write', () => {
  it('is declared by every plan, and a tier C plan declares the text to type', () => {
    for (const [name, plan] of Object.entries(WRITE_PLANS)) {
      expect(['A', 'B', 'C'], name).toContain(plan.tier);
      expect(confirmTextOf(name, {}, null) === null, name).toBe(plan.tier !== 'C');
    }
  });

  it('is never auto, in either mode, and is above A for a removal', () => {
    for (const tool of TOOLS.filter((candidate) => candidate.access === 'write')) {
      for (const mode of ['ask', 'act'] as const) {
        const verdict = approvalPolicy({ mode, annotations: tool.annotations, tool: tool.name });
        expect(verdict, `${tool.name} in ${mode}`).not.toBe('auto');
      }
      expect(['A', 'B', 'C'], tool.name).toContain(tierOfTool(tool.name));
      if (removesTarget(tool.name)) expect(tierOfTool(tool.name), tool.name).not.toBe('A');
    }
  });

  it('names the kind of record of every plan above tier A', () => {
    for (const [name, plan] of Object.entries(WRITE_PLANS)) {
      if (plan.tier !== 'A') expect(plan.kind, name).toBeDefined();
    }
  });

  it('carries a precondition on every PUT tool: the etag it was given, or a create that is refused for what exists', () => {
    for (const tool of TOOLS.filter((candidate) => candidate.routeKey.startsWith('PUT '))) {
      const shape = (tool.input as { shape?: Record<string, unknown> }).shape ?? {};
      const createOnly = tool.name === 'set_message_override';
      expect('if_match' in shape || createOnly, tool.name).toBe(true);
    }
  });

  it('marks as replacing every write that is a PUT, and the restore whose card names what it creates', () => {
    for (const tool of TOOLS.filter((candidate) => candidate.access === 'write')) {
      expect(replacesState(tool.name), tool.name).toBe(
        tool.routeKey.startsWith('PUT ') || REREAD.includes(tool.name),
      );
    }
  });
});

describe('the cards of the mail, domain, flow and scope writes', () => {
  const PERSON = { id: ID, username: 'ada', email: 'ada@example.com', enabled: true };

  it('names the person by address, the domain by host, and reads each before it acts', () => {
    for (const tool of ['send_verification', 'send_password_reset', 'send_actions_email']) {
      expect(targetOf(tool, { id: ID }, PERSON)).toEqual({
        type: 'person',
        id: ID,
        name: 'ada@example.com',
      });
      expect(readStepOf(tool, { id: ID })).toEqual({ tool: 'get_subject', args: { id: ID } });
      expect(tierOfTool(tool)).toBe('A');
    }
    expect(targetOf('send_password_reset', { id: ID }, { ...PERSON, email: null }).name).toBe(
      'ada',
    );
    expect(targetOf('verify_domain', { id: ID }, { host: 'login.example.com' })).toEqual({
      type: 'domain',
      id: ID,
      name: 'login.example.com',
    });
    expect(readStepOf('verify_domain', { id: ID })).toEqual({
      tool: 'get_domain',
      args: { id: ID },
    });
  });

  it('shows where a mail goes, from the record the server read, and where a test message goes', () => {
    for (const tool of ['send_verification', 'send_password_reset', 'send_actions_email']) {
      expect(afterOf(tool, [], { id: ID }, PERSON), tool).toEqual({ sends_to: 'ada@example.com' });
      expect(afterOf(tool, [], { id: ID }, { ...PERSON, email: null }), tool).toEqual({
        sends_to: null,
      });
    }
    expect(
      afterOf('send_actions_email', ['actions'], { actions: ['update-password'] }, PERSON),
    ).toEqual({
      actions: '["update-password"]',
      sends_to: 'ada@example.com',
    });
    expect(afterOf('test_mail_relay', [], {}, PERSON)).toEqual({ sends_to: 'ada@example.com' });
    const domain = {
      host: 'a.example.com',
      dns_record: { name: '_odudu.a.example.com', value: 'x' },
    };
    expect(afterOf('verify_domain', [], { id: ID }, domain)).toEqual({
      looks_up: '_odudu.a.example.com',
    });
    expect(afterOf('verify_domain', [], { id: ID }, { host: 'a', dns_record: null })).toEqual({
      looks_up: null,
    });
  });

  it('shows no before for a mail, so no field of the call reads as null beside a value', () => {
    const input = { id: ID, actions: ['update-password'], client_id: 'app' };
    const names = ['actions', 'client_id'];
    expect(beforeOf('send_actions_email', names, input, PERSON)).toEqual({});
    expect(beforeOf('test_mail_relay', [], {}, PERSON)).toEqual({});
  });

  it('refuses a mail for a person with no address, and a test message with none of the administrator’s own', () => {
    for (const tool of ['send_verification', 'send_password_reset', 'send_actions_email']) {
      expect(refusalOf(tool, { ...PERSON, email: null })).toMatch(/no email address/u);
      expect(refusalOf(tool, PERSON)).toBeNull();
    }
    expect(refusalOf('test_mail_relay', { ...PERSON, email: '' })).toMatch(/administrator/u);
    expect(refusalOf('test_mail_relay', PERSON)).toBeNull();
  });

  it('follows the administrator’s own id to the record the address is read from', () => {
    expect(followStepOf('test_mail_relay', { subjectId: ID })).toEqual({
      tool: 'get_subject',
      args: { id: ID },
    });
    expect(followStepOf('test_mail_relay', {})).toBeUndefined();
    expect(followStepOf('send_verification', PERSON)).toBeUndefined();
  });

  it('is moved when the address a mail goes to is no longer the one the card showed', () => {
    const stored = { sends_to: 'ada@example.com' };
    expect(factsMoved('send_password_reset', { id: ID }, stored, PERSON)).toBe(false);
    expect(
      factsMoved('send_password_reset', { id: ID }, stored, {
        ...PERSON,
        email: 'eve@example.com',
      }),
    ).toBe(true);
    expect(factsMoved('test_mail_relay', {}, stored, { ...PERSON, email: null })).toBe(true);
    expect(factsMoved('create_flow', {}, null, {})).toBe(false);
  });

  it('shows what a create sets and reads nothing before it', () => {
    for (const tool of ['create_domain', 'create_flow']) {
      expect(readStepOf(tool, {}), tool).toBeUndefined();
      expect(beforeOf(tool, [], {}, undefined), tool).toBeNull();
    }
    const input = { idempotency_key: 'k', name: 'two-factor', steps: [{ authenticator: 'otp' }] };
    expect(afterOf('create_flow', changedFields(byName('create_flow'), input), input)).toEqual({
      name: 'two-factor',
      steps: '[{"authenticator":"otp"}]',
    });
  });

  it('shows the built-in scopes the restore would create, from the read the server made', () => {
    const page = {
      items: [
        { name: 'openid', present: true },
        { name: 'email', present: false },
        { name: 'address', present: false },
      ],
    };
    expect(diffOf('restore_builtin_scopes', {}, page)).toEqual({
      kind: 'set',
      added: ['address', 'email'],
      removed: [],
    });
    expect(diffOf('restore_builtin_scopes', {}, { items: [] })).toEqual({
      kind: 'set',
      added: [],
      removed: [],
    });
    expect(beforeOf('restore_builtin_scopes', [], {}, page)).toEqual({});
    expect(beforeOf('restore_builtin_scopes', [], {}, { nothing: true })).toBeUndefined();
    expect(readStepOf('restore_builtin_scopes', {})).toEqual({
      tool: 'list_builtin_scopes',
      args: {},
    });
  });

  it('closes the restore’s approval when the scopes it would create have changed', () => {
    const was = { items: [{ name: 'email', present: false }] };
    const now = { items: [{ name: 'address', present: false }] };
    const shown = diffOf('restore_builtin_scopes', {}, was);
    if (shown === 'oversize' || shown === undefined) throw new Error('no diff');
    expect(diffMoved('restore_builtin_scopes', {}, shown, was)).toBe(false);
    expect(diffMoved('restore_builtin_scopes', {}, shown, now)).toBe(true);
  });
});

describe('what moved since the card', () => {
  const stored = { message: 'old' };
  const page = (message: string) => [{ locale: 'en', key: 'login.title', message }];
  const input = { locale: 'en', key: 'login.title', message: 'new' };

  it('is nothing when the target still reads as the card showed it', () => {
    expect(stateMoved('set_message_override', ['message'], input, stored, page('old'))).toBe(false);
  });

  it('is a change in a field the call names, or a target that appeared or went', () => {
    expect(stateMoved('set_message_override', ['message'], input, stored, page('other'))).toBe(
      true,
    );
    expect(stateMoved('set_message_override', ['message'], input, null, page('old'))).toBe(true);
    expect(stateMoved('set_message_override', ['message'], input, stored, [])).toBe(true);
  });

  it('is nothing for a create that still finds nothing there', () => {
    expect(stateMoved('set_message_override', ['message'], input, null, [])).toBe(false);
  });
});

describe('a set change', () => {
  it('lists what is added and removed, sorted, from the two sides', () => {
    expect(setDiff(['b', 'a', 'c'], ['c', 'd', 'a'])).toEqual({
      kind: 'set',
      added: ['d'],
      removed: ['b'],
    });
    expect(setDiff(['a'], ['a'])).toEqual({ kind: 'set', added: [], removed: [] });
  });

  it('shows forty names a side whole and refuses one more, or a name too long', () => {
    const names = (count: number) => Array.from({ length: count }, (_, i) => `role-${String(i)}`);
    expect(setDiff([], names(SET_DIFF_MAX))).toMatchObject({ kind: 'set' });
    expect(setDiff([], names(SET_DIFF_MAX + 1))).toBe('oversize');
    expect(setDiff(names(SET_DIFF_MAX + 1), [])).toBe('oversize');
    expect(setDiff([], ['x'.repeat(SET_DIFF_NAME_MAX + 1)])).toBe('oversize');
  });

  it('is nothing for a tool that replaces no list', () => {
    expect(diffOf('update_role_description', { id: ID }, {})).toBeUndefined();
  });
});
