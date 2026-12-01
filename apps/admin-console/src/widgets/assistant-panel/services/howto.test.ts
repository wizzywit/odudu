import { expect, it } from 'vitest';
import { linesWithCards } from '#/widgets/assistant-panel/services/feed';
import {
  HOWTO_TOOL,
  howtoCards,
  readHowto,
  segmentsOf,
} from '#/widgets/assistant-panel/services/howto';
import { drawMessage, readParts } from '#/widgets/assistant-panel/services/parts';
import type { StepLine } from '#/widgets/assistant-panel/types/chat';

const RECORD = {
  id: 'sessions.end-all',
  kind: 'human-only',
  area: 'Sessions',
  path: '/sessions',
  controls: ['Sessions', 'End every session'],
  steps: [
    'Open **Sessions** in the menu.',
    'Choose **End every session** and read what the dialog says.',
    'Confirm. Every live session ends, yours included.',
  ],
  needs: 'manage-sessions',
  prepare: { kind: 'link' },
  reason: 'The route cannot spare the approver’s own session.',
  topics: ['end every session'],
};

// The server's own escaping of a `<` inside the fence, so a name cannot spell a mark.
const fenced = (value: unknown): string =>
  `<tool-data>${JSON.stringify(value).replaceAll('<', '\\u003c')}</tool-data>`;

const answer = (...items: unknown[]): string => fenced({ data: { items } });

it('reads the records a finished call answered, with the variant the server chose', () => {
  const read = readHowto(answer({ ...RECORD, variant: 'own-capability' }));
  expect(read).toEqual([
    {
      id: 'sessions.end-all',
      kind: 'human-only',
      area: 'Sessions',
      path: '/sessions',
      steps: RECORD.steps,
      needs: 'manage-sessions',
      prepare: { kind: 'link' },
      reason: RECORD.reason,
      variant: 'own-capability',
      variants: [],
    },
  ]);
  expect(readHowto(answer())).toEqual([]);
});

it('reads a form that was prepared, with where the secret is shown', () => {
  const read = readHowto(
    answer({
      ...RECORD,
      prepare: { kind: 'form', fields: ['Host', 'Port'], shownOnce: 'It is shown once.' },
    }),
  );
  expect(read?.[0]?.prepare).toEqual({
    kind: 'form',
    fields: ['Host', 'Port'],
    shownOnce: 'It is shown once.',
  });
});

it('reads nothing from an output that is not an answer of the tool', () => {
  expect(readHowto(undefined)).toBeNull();
  expect(readHowto({ data: { items: [] } })).toBeNull();
  expect(readHowto('{"data":{"items":[]}}')).toBeNull();
  expect(readHowto('<tool-data>not json</tool-data>')).toBeNull();
  expect(readHowto(fenced({ error: { title: 'The tool could not be run' } }))).toBeNull();
  expect(readHowto(answer({ ...RECORD, steps: 'one' }))).toBeNull();
  expect(readHowto(answer({ ...RECORD, kind: 'other' }))).toBeNull();
  expect(readHowto(answer({ ...RECORD, prepare: { kind: 'form' } }))).toBeNull();
  expect(readHowto(answer(RECORD, 'text'))).toBeNull();
});

it('cuts a step at its bold marks into plain words and control names', () => {
  expect(segmentsOf('Choose **End every session** and read it.')).toEqual([
    { text: 'Choose ', control: false },
    { text: 'End every session', control: true },
    { text: ' and read it.', control: false },
  ]);
  expect(segmentsOf('**Sessions**')).toEqual([{ text: 'Sessions', control: true }]);
  expect(segmentsOf('No controls here.')).toEqual([{ text: 'No controls here.', control: false }]);
});

it('draws a record as a card that opens its page in the tenant the conversation acts in', () => {
  const records = readHowto(answer(RECORD)) ?? [];
  const [card] = howtoCards(records, 'demo');
  expect(card).toMatchObject({
    id: 'sessions.end-all',
    heading: 'Sessions',
    note: 'You need the manage-sessions capability.',
    reason: RECORD.reason,
    prepared: null,
    href: '/console/demo/sessions',
    openLabel: 'Open Sessions',
  });
  expect(card?.steps[1]).toEqual([
    { text: 'Choose ', control: false },
    { text: 'End every session', control: true },
    { text: ' and read what the dialog says.', control: false },
  ]);
});

it('tells a person who lacks the capability so and nothing of the steps, pages or controls', () => {
  const records = readHowto(answer({ ...RECORD, variant: 'own-capability' })) ?? [];
  const [card] = howtoCards(records, 'demo');
  expect(card).toMatchObject({
    heading: 'Not available to you',
    steps: [],
    href: null,
    note: 'You do not hold the manage-sessions capability. Ask an administrator who does.',
  });
  expect(JSON.stringify(card)).not.toContain('Sessions');
});

it('reads nothing from a record whose path is not a console path', () => {
  for (const path of ['sessions', '//evil.example', '/a/../b', '/Sessions', '/x?y=1']) {
    expect(readHowto(answer({ ...RECORD, path })), path).toBeNull();
  }
});

it('draws the steps of a variant when the record has them, and its own otherwise', () => {
  const variants = [
    { when: 'cross-tenant', steps: ['Open the tenant.', 'Open **Sessions**.', 'Choose it.'] },
  ];
  const chosen = readHowto(answer({ ...RECORD, variants, variant: 'cross-tenant' })) ?? [];
  expect(howtoCards(chosen, 'demo')[0]?.steps).toHaveLength(3);
  expect(howtoCards(chosen, 'demo')[0]?.steps[0]).toEqual([
    { text: 'Open the tenant.', control: false },
  ]);
  const plain = readHowto(answer({ ...RECORD, variants })) ?? [];
  expect(howtoCards(plain, 'demo')[0]?.steps[0]?.[0]?.text).toBe('Open ');
});

it('has no page to open for the overview, for no tenant, or beside a page it does not know', () => {
  const overview = readHowto(answer({ ...RECORD, path: '/' })) ?? [];
  expect(howtoCards(overview, 'demo')[0]?.href).toBeNull();
  expect(howtoCards(readHowto(answer(RECORD)) ?? [], '')[0]?.href).toBeNull();
  const unknown = readHowto(answer({ ...RECORD, path: '/nowhere' })) ?? [];
  expect(howtoCards(unknown, 'demo')[0]?.openLabel).toBe('Open Sessions');
});

it('says what was prepared for a form, and where a secret is shown once', () => {
  const records =
    readHowto(
      answer({
        ...RECORD,
        prepare: {
          kind: 'form',
          fields: ['Host', 'Port'],
          shownOnce: 'The password is shown once.',
        },
      }),
    ) ?? [];
  expect(howtoCards(records, 'demo')[0]?.prepared).toBe(
    'Fill in: Host, Port. The password is shown once.',
  );
});

const call = (state: string, output?: unknown) => ({
  type: `tool-${HOWTO_TOOL}`,
  toolCallId: 'h-1',
  state,
  input: { topic: 'end every session' },
  ...(output === undefined ? {} : { output }),
});

it('draws the steps under the call that answered, and only from this tool', () => {
  const done = readParts([call('output-available', answer(RECORD))]);
  expect(done[0]).toMatchObject({ kind: 'tool', name: HOWTO_TOOL });
  const message = drawMessage('m', 'assistant', done, {}, 'demo');
  const block = message.blocks[0];
  const steps = block?.kind === 'steps' ? block.steps : [];
  expect(steps[0]?.howto).toHaveLength(1);
  expect(steps[0]?.howto[0]?.href).toBe('/console/demo/sessions');

  const other = readParts([
    {
      type: 'tool-list_clients',
      toolCallId: 'l-1',
      state: 'output-available',
      input: {},
      output: answer(RECORD),
    },
  ]);
  const drawn = drawMessage('m', 'assistant', other, {}, 'demo').blocks[0];
  expect(drawn?.kind === 'steps' ? drawn.steps[0]?.howto : null).toEqual([]);

  const running = readParts([call('input-available')]);
  const pending = drawMessage('m', 'assistant', running, {}, 'demo').blocks[0];
  expect(pending?.kind === 'steps' ? pending.steps[0]?.howto : null).toEqual([]);
});

it('keeps a step that gave console steps in view when the list is put away', () => {
  const [part] = readParts([call('output-available', answer(RECORD))]);
  const block = drawMessage('m', 'assistant', part === undefined ? [] : [part], {}, 'demo')
    .blocks[0];
  const steps: StepLine[] = block?.kind === 'steps' ? block.steps : [];
  expect(linesWithCards(steps, false, []).map((line) => line.step.id)).toEqual(['h-1']);
});
