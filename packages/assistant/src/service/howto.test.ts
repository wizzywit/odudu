import { howtoInputSchema, howtoResultSchema } from '@odudu/contracts/admin';
import { guidanceExists, guidanceFor, TOOLS, type JsonValue } from '@odudu/mcp';
import { describe, expect, it } from 'vitest';
import { FENCE_CLOSE, FENCE_OPEN, toSdkTools } from '#/service/tool-bridge';
import { HOWTO_TOOL, howtoResult, howtoSdkTool } from '#/service/howto';
import { ADMIN_REACH_GUIDANCE, humanOnlyDenial, humanOnlyResult } from '#/service/human-only';
import { MASKED, maskSecrets } from '#/service/mask-secrets';
import { HUMAN_ONLY_DENIAL } from '#/service/proposal-rules';

const OPTIONS = { toolCallId: 't1', messages: [], context: {} };
const ACT = { mode: 'act', crossTenant: false } as const;

function unfenced(output: unknown): unknown {
  const text = String(output);
  expect(text.startsWith(FENCE_OPEN)).toBe(true);
  expect(text.endsWith(FENCE_CLOSE)).toBe(true);
  return JSON.parse(text.slice(FENCE_OPEN.length, -FENCE_CLOSE.length)) as unknown;
}

describe('the input of console_howto', () => {
  it('takes an id, an operation or a topic and refuses an empty ask or an extra field', () => {
    expect(howtoInputSchema.safeParse({ topic: 'delete a group' }).success).toBe(true);
    expect(howtoInputSchema.safeParse({ id: 'sessions.end-all' }).success).toBe(true);
    expect(howtoInputSchema.safeParse({}).success).toBe(false);
    expect(howtoInputSchema.safeParse({ topic: '  ' }).success).toBe(false);
    expect(howtoInputSchema.safeParse({ topic: 'x', route: 'y' }).success).toBe(false);
    expect(howtoInputSchema.safeParse({ topic: 'x'.repeat(201) }).success).toBe(false);
  });
});

describe('what console_howto answers', () => {
  it('is the matching records in the shape the console reads, at most five', () => {
    const result = howtoResult({ topic: 'delete' }, ACT);
    expect(howtoResultSchema.safeParse(result.data).success).toBe(true);
    expect(result.data.items.length).toBeLessThanOrEqual(5);
  });

  it('holds no secret in the answer of any record, by name or by shape', () => {
    const ids = [
      ...new Set(
        ['create', 'delete', 'change', 'set', 'end', 'send', 'publish', 'revoke', 'upload'].flatMap(
          (word) => guidanceFor({ topic: word }).map((record) => record.id),
        ),
      ),
    ];
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) {
      const text = JSON.stringify(howtoResult({ id }, ACT));
      const parsed: JsonValue = JSON.parse(text) as JsonValue;
      expect(JSON.stringify(maskSecrets(parsed)), id).toBe(text);
      expect(text, id).not.toContain(MASKED);
    }
  });

  it('is offered as a tool that runs at once and answers inside the data fence', async () => {
    const tool = howtoSdkTool(() => Promise.resolve(ACT));
    const output = await tool.execute({ topic: 'end every session' }, OPTIONS);
    const body = unfenced(output) as { data: { items: { id: string }[] } };
    expect(body.data.items[0]?.id).toBe('sessions.end-all');
  });

  it('names the variant the server chose for the person, from what they hold', async () => {
    const tool = howtoSdkTool(() =>
      Promise.resolve({ holds: new Set(['view-audit']), mode: 'ask', crossTenant: false } as const),
    );
    const output = await tool.execute({ id: 'sessions.end-all' }, OPTIONS);
    const body = unfenced(output) as { data: { items: { variant?: string }[] } };
    expect(body.data.items[0]?.variant).toBe('own-capability');
  });

  it('says nothing for a topic it does not hold', async () => {
    const tool = howtoSdkTool(() => Promise.resolve(ACT));
    const output = await tool.execute({ topic: 'book a holiday' }, OPTIONS);
    expect(unfenced(output)).toEqual({ data: { items: [] } });
  });
});

describe('a refusal as human-only', () => {
  it('carries the id of a record that resolves, and the reason in one line', () => {
    const { error } = humanOnlyResult(ADMIN_REACH_GUIDANCE);
    expect(error.kind).toBe('human_only');
    expect(guidanceExists(error.guidance_id)).toBe(true);
    expect(error.reason).toMatch(/\S/u);
    expect(error.reason).not.toMatch(/\n/u);
  });

  it('is what the model reads when an approved change came to reach an administrator capability', async () => {
    const write = TOOLS.find((tool) => tool.access === 'write');
    if (write === undefined) throw new Error('no write tool');
    const tools = toSdkTools(
      [write],
      () => Promise.reject(new Error('no door')),
      undefined,
      () => Promise.resolve({ kind: 'human_only' }),
    );
    const output = String(await tools[write.name]?.execute?.({}, OPTIONS));
    const body = unfenced(output) as { error: { kind: string; guidance_id: string } };
    expect(body.error.kind).toBe('human_only');
    expect(guidanceExists(body.error.guidance_id)).toBe(true);
  });

  it('names the record in a refusal at proposal, for every group a target can rise to', () => {
    for (const group of ['admin-capability-reach', 'self-authority', 'own-session'] as const) {
      const text = humanOnlyDenial(group, HUMAN_ONLY_DENIAL);
      expect(text).toContain(HOWTO_TOOL);
      const named = /id "([^"]+)"/u.exec(text)?.[1] ?? '';
      expect(guidanceExists(named), group).toBe(true);
    }
  });
});
