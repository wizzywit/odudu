import { TOOLS } from '@odudu/mcp';
import { toUIMessageStream, type UIMessage } from 'ai';
import { convertArrayToReadableStream, MockLanguageModelV3 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { HOWTO_TOOL } from '#/service/howto';
import { FREE_CHAT } from '#/service/profiles';
import { startTurn, type RunTurnDeps } from '#/usecase/run-turn';
import type { TurnApprovals } from '#/usecase/tool-approval';

const USAGE = {
  inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 2, text: 2, reasoning: 0 },
};

type Part = Record<string, unknown>;

const call = (input: unknown, id = 'h-1'): Part[] => [
  {
    type: 'tool-call',
    toolCallId: id,
    toolName: HOWTO_TOOL,
    input: JSON.stringify(input),
  },
  { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage: USAGE },
];

const answer: Part[] = [
  { type: 'text-start', id: 'a' },
  { type: 'text-delta', id: 'a', delta: 'Here are the steps.' },
  { type: 'text-end', id: 'a' },
  { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage: USAGE },
];

function scripted(replies: Part[][]): MockLanguageModelV3 {
  let next = 0;
  return new MockLanguageModelV3({
    doStream: () => {
      const reply = replies[Math.min(next, replies.length - 1)] ?? [];
      next += 1;
      return Promise.resolve({
        stream: convertArrayToReadableStream([
          { type: 'stream-start', warnings: [] },
          ...reply,
        ] as never),
      });
    },
  });
}

function setup(mode: 'ask' | 'act', withApprovals: boolean) {
  const model = scripted([call({ topic: 'delete a group' }), answer]);
  const callTool = vi.fn<RunTurnDeps['callTool']>();
  const open = vi.fn<TurnApprovals['open']>();
  const deps: RunTurnDeps = {
    model,
    profile: { ...FREE_CHAT, maxSteps: 5 },
    tenantText: 'Acme',
    tools: TOOLS,
    mode,
    history: () => Promise.resolve([]),
    mintToken: () => Promise.resolve({ accessToken: 'token' }),
    callTool,
    capabilities: () => Promise.resolve(new Set(['manage-tenant'])),
    crossTenant: false,
    ...(withApprovals
      ? {
          approvals: { open, write: vi.fn(), proposed: vi.fn() },
          approvalSecret: new Uint8Array(32),
        }
      : {}),
  };
  return { model, deps, callTool, open };
}

async function run(deps: RunTurnDeps) {
  const message: UIMessage = {
    id: 'u1',
    role: 'user',
    parts: [{ type: 'text', text: 'delete the group eng' }],
  };
  const started = await startTurn(deps, {
    conversationId: '0192a0a0-0000-7000-8000-0000000000c1',
    message,
    signal: new AbortController().signal,
  });
  const reader = toUIMessageStream({
    stream: started.result.stream,
    tools: started.tools,
    originalMessages: [message],
    generateMessageId: () => 'm-new',
    onError: () => 'failed',
  }).getReader();
  const outputs: unknown[] = [];
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    if (next.value.type === 'tool-output-available') outputs.push(next.value.output);
  }
  return { outputs, started };
}

describe('console_howto in a turn', () => {
  it.each([
    ['Ask without a door to a change', 'ask', false],
    ['Ask with approvals on', 'ask', true],
    ['Act', 'act', true],
  ] as const)('is offered and answers at once in %s', async (_label, mode, withApprovals) => {
    const { model, deps, callTool, open } = setup(mode, withApprovals);
    const { outputs, started } = await run(deps);
    expect(Object.keys(started.tools)).toContain(HOWTO_TOOL);
    expect(open).not.toHaveBeenCalled();
    expect(callTool).not.toHaveBeenCalled();
    expect(String(outputs[0])).toContain('groups.change');
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain('groups.change');
  });

  it('is offered to a task too, beside the reads it names', async () => {
    const { deps } = setup('ask', false);
    const { started } = await run({
      ...deps,
      profile: { ...FREE_CHAT, maxSteps: 5, tools: ['get_subject'] },
    });
    expect(Object.keys(started.tools)).toContain(HOWTO_TOOL);
  });

  it('is never a catalogue tool, so the bypass of approval cannot name one', () => {
    expect(TOOLS.map((entry) => entry.name)).not.toContain(HOWTO_TOOL);
  });

  it('reads what the person holds once for a turn', async () => {
    const capabilities = vi.fn(() => Promise.resolve(new Set(['manage-tenant'])));
    const model = scripted([
      call({ topic: 'delete a group' }),
      call({ topic: 'delete a role' }, 'h-2'),
      answer,
    ]);
    const { deps } = setup('act', true);
    await run({ ...deps, model, capabilities });
    expect(capabilities).toHaveBeenCalledTimes(1);
  });
});
