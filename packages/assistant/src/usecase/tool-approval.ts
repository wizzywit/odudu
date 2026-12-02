import { CONFIRM_TEXT_MAX, type AssistantApprovalCard } from '@odudu/contracts/admin';
import type { RegisteredTool, ToolResult } from '@odudu/mcp';
import type { ToolApprovalStatus } from 'ai';
import type { ConversationMode } from '#/repository/conversations';
import type { CardBody } from '#/repository/approvals';
import {
  afterOf,
  beforeOf,
  changedFields,
  confirmTextOf,
  cursorOf,
  diffOf,
  grantsOf,
  mayCreate,
  oversizeBefore,
  oversizeField,
  readStepOf,
  followStepOf,
  refusalOf,
  removesTarget,
  targetKindOf,
  targetOf,
  tierOfTool,
  titleOf,
} from '#/service/approval-card';
import type { CapRefusal } from '#/service/approval-limits';
import {
  asRows,
  capDenial,
  FAILED_DENIAL,
  inHistory,
  oversizeDenial,
  readFailure,
  beforeDenial,
  HUMAN_ONLY_DENIAL,
  MISSING_DENIAL,
  UNREADABLE_DENIAL,
} from '#/service/proposal-rules';
import { HOWTO_TOOL, humanOnlyDenial } from '#/service/human-only';
import { tierOf, type FactsReader, type Tier } from '#/service/tier';
import { approvalPolicy, ASK_MODE_DENIAL } from '#/service/approval-policy';
import type { CallWrite } from '#/service/tool-bridge';
import { policyDecision } from '#/service/trace-decisions';
import type { OnDecision } from '#/usecase/trace-recorder';

export type OpenOutcome =
  | { kind: 'opened'; card: AssistantApprovalCard }
  | { kind: 'refused'; reason: CapRefusal | 'limit' };

/**
 * What a turn needs to let the model propose changes: to store one for the
 * person, to run one that was approved, and to say when one now waits.
 */
export interface TurnApprovals {
  readonly open: (call: {
    readonly toolCallId: string;
    readonly tool: string;
    readonly input: unknown;
    readonly body: CardBody;
  }) => Promise<OpenOutcome>;
  readonly write: (
    ...call: [...Parameters<CallWrite>, read: PolicyDeps['read']]
  ) => ReturnType<CallWrite>;
  /** A change now waits for the person: its card is sent, and the turn will end on it. */
  readonly proposed: (card: AssistantApprovalCard) => void;
}

export interface PolicyDeps {
  readonly mode: ConversationMode;
  readonly tools: readonly RegisteredTool[];
  /** Reads with the conversation's own read token, as any other read of the turn. */
  readonly read: (
    name: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<ToolResult>;
  readonly approvals: TurnApprovals;
  readonly signal?: AbortSignal | undefined;
  readonly log?: (event: string, detail: Record<string, unknown>) => void;
  /** Where a change's verdict is recorded; a read, which always runs, is not. */
  readonly onDecision?: OnDecision;
  /**
   * What the server knows of a target, for the tier of a removal or a change of
   * who may do what. Without it only a tier A change is proposed.
   */
  readonly facts?: FactsReader;
}

// A page of overrides holds at most 200 and a tenant at most 500 in all.
const READ_PAGES = 3;

export type Found = { kind: 'data'; data: unknown } | { kind: 'missing' } | { kind: 'unreadable' };

// Reads the target the way its plan says, following a cursor where the read is
// a page. An error that is not a 404 is unreadable, which refuses the proposal:
// the person is never asked to approve a change the server could not look at.
export async function readTarget(
  deps: Pick<PolicyDeps, 'read' | 'signal'>,
  tool: string,
  input: unknown,
): Promise<Found> {
  const step = readStepOf(tool, input);
  if (step === undefined) return { kind: 'data', data: undefined };
  const rows: unknown[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < READ_PAGES; page += 1) {
    const result = await deps.read(
      step.tool,
      cursor === undefined ? step.args : { ...step.args, cursor },
      deps.signal,
    );
    const failure = readFailure(result);
    if (failure !== null) return { kind: failure };
    const data = result.structuredContent.data;
    cursor = cursorOf(tool, result.structuredContent);
    if (cursor === undefined) {
      const whole = rows.length === 0 ? data : [...rows, ...asRows(data)];
      const next = followStepOf(tool, whole);
      if (next === undefined) return { kind: 'data', data: whole };
      const followed = await deps.read(next.tool, next.args, deps.signal);
      const failure = readFailure(followed);
      if (failure !== null) return { kind: failure };
      return { kind: 'data', data: followed.structuredContent.data };
    }
    if (!Array.isArray(data)) return { kind: 'unreadable' };
    rows.push(...asRows(data));
  }
  return { kind: 'unreadable' };
}

// The tier of the call for this target, or why it is not proposed.
export async function tierFor(
  facts: PolicyDeps['facts'],
  tool: string,
  input: unknown,
  id: string | undefined,
): Promise<Tier | { denied: string }> {
  if (tierOfTool(tool) === 'A') return 'A';
  if (facts === undefined) return { denied: FAILED_DENIAL };
  const kind = targetKindOf(tool);
  const read = await facts({
    kind,
    id,
    removes: removesTarget(tool),
    granted: grantsOf(tool, input),
  });
  const outcome = tierOf(tool, { kind }, read);
  return typeof outcome === 'object'
    ? { denied: humanOnlyDenial(outcome.x, HUMAN_ONLY_DENIAL) }
    : outcome;
}

async function propose(
  deps: PolicyDeps,
  entry: RegisteredTool,
  call: { readonly toolCallId: string; readonly input: unknown },
): Promise<ToolApprovalStatus> {
  const names = changedFields(entry, call.input);
  const tooLong = oversizeField(names, call.input);
  if (tooLong !== undefined) return { type: 'denied', reason: oversizeDenial(tooLong) };
  const found = await readTarget(deps, entry.name, call.input);
  if (found.kind === 'missing') return { type: 'denied', reason: MISSING_DENIAL };
  if (found.kind === 'unreadable') return { type: 'denied', reason: UNREADABLE_DENIAL };
  const refusal = refusalOf(entry.name, found.data);
  if (refusal !== null) return { type: 'denied', reason: refusal };
  const before = beforeOf(entry.name, names, call.input, found.data);
  const denial = beforeDenial({
    before,
    hasRead: readStepOf(entry.name, call.input) !== undefined,
    mayCreate: mayCreate(entry.name),
  });
  if (denial !== null) return { type: 'denied', reason: denial };
  const bigBefore = before === undefined ? undefined : oversizeBefore(before);
  if (bigBefore !== undefined) return { type: 'denied', reason: oversizeDenial(bigBefore) };
  if (before === undefined) return { type: 'denied', reason: FAILED_DENIAL };
  const target = targetOf(entry.name, call.input, found.data);
  const tier = await tierFor(deps.facts, entry.name, call.input, target.id);
  if (typeof tier === 'object') return { type: 'denied', reason: tier.denied };
  const diff = diffOf(entry.name, call.input, found.data);
  if (diff === 'oversize') return { type: 'denied', reason: oversizeDenial('the list') };
  const confirmWith = confirmTextOf(entry.name, call.input, before);
  if (confirmWith !== null && confirmWith.length > CONFIRM_TEXT_MAX) {
    return { type: 'denied', reason: oversizeDenial('the name to type') };
  }
  const outcome = await deps.approvals.open({
    toolCallId: call.toolCallId,
    tool: entry.name,
    input: call.input,
    body: {
      title: titleOf(entry.name),
      tier,
      confirm_with: confirmWith,
      target,
      before,
      after: afterOf(entry.name, names, call.input, found.data),
      ...(diff === undefined ? {} : { diff }),
    },
  });
  if (outcome.kind === 'refused') return { type: 'denied', reason: capDenial(outcome.reason) };
  deps.approvals.proposed(outcome.card);
  return 'user-approval';
}

interface HistoryMessage {
  readonly role: string;
  readonly content: unknown;
}

/**
 * The SDK's `toolApproval` for a turn: a read runs, a write is refused in Ask
 * mode and, in Act mode, stored for the person to decide before the model hears
 * of it. The reasons returned are what the model reads; the card the person
 * sees is built from the stored call and a read the server made, never from
 * anything the model wrote. The SDK asks again for a call whose decision has
 * come back, and that second question opens nothing.
 */
export function toolApprovalFor(deps: PolicyDeps): (options: {
  readonly toolCall: {
    readonly toolName: string;
    readonly toolCallId: string;
    readonly input: unknown;
  };
  readonly messages: readonly HistoryMessage[];
}) => Promise<ToolApprovalStatus> {
  const byName = new Map(deps.tools.map((tool) => [tool.name, tool]));
  return async ({ toolCall, messages }) => {
    // The how-to answer reads a registry in this process: no door, nothing to approve.
    // Only while the name is not a catalogue tool: the catalogue never holds it.
    if (toolCall.toolName === HOWTO_TOOL && !byName.has(HOWTO_TOOL)) return undefined;
    const entry = byName.get(toolCall.toolName);
    if (entry === undefined) return { type: 'denied', reason: FAILED_DENIAL };
    const verdict = approvalPolicy({
      mode: deps.mode,
      annotations: entry.annotations,
      tool: entry.name,
    });
    if (verdict === 'auto') return undefined;
    const answer = async (): Promise<ToolApprovalStatus> => {
      if (verdict === 'deny') return { type: 'denied', reason: ASK_MODE_DENIAL };
      if (inHistory(messages, toolCall.toolCallId)) return 'user-approval';
      try {
        return await propose(deps, entry, toolCall);
      } catch (error) {
        deps.log?.('assistant.proposal_failed', {
          tool: entry.name,
          error: error instanceof Error ? error.name : 'unknown',
        });
        return { type: 'denied', reason: FAILED_DENIAL };
      }
    };
    const status = await answer();
    deps.onDecision?.('policy', policyDecision(entry.name, deps.mode, verdict, status));
    return status;
  };
}
