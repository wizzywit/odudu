import type { HowtoContext, RegisteredTool, ToolResult } from '@odudu/mcp';
import {
  convertToModelMessages,
  stepCountIs,
  ToolLoopAgent,
  wrapLanguageModel,
  type LanguageModel,
  type Telemetry,
  type ToolSet,
  type UIMessage,
} from 'ai';
import { compactHistory } from '#/service/compact';
import { boundHistory } from '#/service/context';
import { HOWTO_TOOL, howtoSdkTool } from '#/service/howto';
import { inputUpperBound } from '#/service/estimate';
import { stepLimitFor } from '#/service/limits';
import { maskEmailAddresses } from '#/service/mask-emails';
import { activeToolsFor, type TaskProfile } from '#/service/profiles';
import {
  MAX_OUTPUT_TOKENS,
  MAX_REQUEST_TOKENS,
  requestParts,
  toolDefinitionsText,
} from '#/service/request-size';
import { runKey, RunLapsed } from '#/service/run-key';
import { assistantTools, assistantWriteTools } from '#/service/tool-set';
import type { ConversationMode } from '#/repository/conversations';
import type { FactsReader } from '#/service/tier';
import { toolApprovalFor, type TurnApprovals } from '#/usecase/tool-approval';
import { buildSystemPrompt } from '#/service/system-prompt';
import { toSdkTools } from '#/service/tool-bridge';
import { narrowingDecision, promptHashOf, trimmingDecision } from '#/service/trace-decisions';
import type { TurnBudgetPort } from '#/usecase/budget-hooks';
import type { OnDecision } from '#/usecase/trace-recorder';

/**
 * What a turn writes to its trace. The integrations are passed to the agent for
 * this call, which replaces any registered globally, so the recorder is the
 * first of them and an operator's exporter goes in the same list.
 */
export interface TurnTrace {
  readonly integrations: readonly Telemetry[];
  /** Opens the turn's row; `promptHash` stands for the system prompt, which is not kept. */
  readonly begin: (promptHash: string) => Promise<void>;
  readonly onDecision: OnDecision;
}

export interface RunTurnDeps {
  readonly model: LanguageModel;
  readonly profile: TaskProfile;
  readonly tenantText: string;
  /**
   * The conversation was carried on after a sign-in, so what its tools returned
   * earlier was read under an earlier one. The model is told, in its instructions.
   */
  readonly earlierSignIn?: boolean;
  // The tenant's `assistant_mask_emails`, read for each turn.
  readonly maskEmails?: boolean;
  readonly tools: readonly RegisteredTool[];
  // The conversation's mode; Ask when absent.
  readonly mode?: ConversationMode;
  // Present, the changes the assistant may propose are offered beside the reads, and each waits for
  // the person; absent, a turn reads only.
  readonly approvals?: TurnApprovals;
  // What the server knows of a target, which decides whether a change that asks
  // more than tier A is proposed. Absent, only tier A changes are.
  readonly facts?: FactsReader;
  // The admin capabilities the person holds, which `console_howto` compares with
  // what a change needs; absent, none is reported missing.
  readonly capabilities?: () => Promise<ReadonlySet<string>>;
  // The conversation acts in a tenant other than the person's own.
  readonly crossTenant?: boolean;
  // Signs each pending approval request, so one that was edited or never made here is
  // refused before its tool runs. Required whenever `approvals` is.
  readonly approvalSecret?: Uint8Array;
  readonly log?: (event: string, detail: Record<string, unknown>) => void;
  // Absent, the turn leaves no trace.
  readonly trace?: TurnTrace;
  // Reserves before each model call and settles after it; absent, the turn is unmetered.
  readonly budget?: TurnBudgetPort;
  // The tenant's most steps for one turn; the profile's own cap applies if it is lower.
  readonly maxStepsPerTurn?: number;
  readonly history: (conversationId: string) => Promise<readonly UIMessage[]>;
  // A short admin token for one call, acting for the conversation's agent
  // instance; `key` names the run and `conversationId` the conversation whose
  // grant it acts on. Calls running at once in one step share a key, so the
  // minting must be safe under it. It throws `RunLapsed` when the instance ran
  // out from idleness.
  readonly mintToken: (
    run: { key: string; conversationId: string },
    signal?: AbortSignal,
  ) => Promise<{ accessToken: string }>;
  // Moves the conversation to the run after `observed`, once however many
  // callers saw it lapse, and answers the generation it is on. Without it a
  // lapse is the call's refusal.
  readonly advanceRun?: (observed: number) => Promise<number>;
  readonly callTool: (
    accessToken: string,
    name: string,
    input: unknown,
    signal?: AbortSignal,
  ) => Promise<ToolResult>;
}

// What the tenant chose for this turn: email addresses in the text sent to
// the provider are masked when `maskEmails` is true.
function masking(deps: RunTurnDeps): (text: string) => string {
  return deps.maskEmails === true ? maskEmailAddresses : (text) => text;
}

export interface TurnInput {
  readonly conversationId: string;
  // The run the conversation is on; 0 for one that has never lapsed.
  readonly generation?: number;
  // The person's new message; absent when a turn resumes after a decision, and
  // the stored messages already end with the answer to carry on from.
  readonly message?: UIMessage;
  readonly signal: AbortSignal;
}

// Every model call goes through the budget's `markSent` first, so a call the
// process dies in the middle of is known to have reached the provider.
function metered(deps: RunTurnDeps): LanguageModel {
  const { model, budget } = deps;
  if (budget === undefined || typeof model === 'string') return model;
  return wrapLanguageModel({
    model,
    middleware: {
      wrapStream: async ({ doStream }) => {
        await budget.markSent();
        return doStream();
      },
      wrapGenerate: async ({ doGenerate }) => {
        await budget.markSent();
        return doGenerate();
      },
    },
  });
}

// One answer per turn: what the person holds does not change within it.
function once<T>(read: () => Promise<T>): () => Promise<T> {
  let held: Promise<T> | undefined;
  return () => (held ??= read());
}

interface Progress {
  steps: number;
  lastFinish: string | undefined;
}

const stepLimit = (deps: RunTurnDeps): number =>
  stepLimitFor(deps.profile.maxSteps, deps.maxStepsPerTurn);

function buildAgent(
  deps: RunTurnDeps,
  tools: ToolSet,
  toolDefinitions: string,
  progress: Progress,
  toolApproval: ReturnType<typeof toolApprovalFor> | undefined,
  prompt: ReturnType<typeof buildSystemPrompt>,
) {
  return new ToolLoopAgent({
    model: metered(deps),
    instructions: [
      { role: 'system', content: prompt.static },
      { role: 'system', content: prompt.tenant },
    ],
    tools,
    ...(toolApproval === undefined ? {} : { toolApproval }),
    ...(deps.approvalSecret === undefined
      ? {}
      : { experimental_toolApprovalSecret: deps.approvalSecret }),
    ...(deps.trace === undefined
      ? {}
      : { telemetry: { integrations: [...deps.trace.integrations] } }),
    maxOutputTokens: Math.min(MAX_OUTPUT_TOKENS, deps.profile.maxTokens),
    stopWhen: stepCountIs(stepLimit(deps)),
    // The compacted messages carry forward, so a long turn is trimmed once and
    // not again at every step, and what is reserved is what is sent.
    prepareStep: async ({ messages, instructions }) => {
      const fixed = inputUpperBound(requestParts(instructions, [], toolDefinitions).fixed);
      const compacted = compactHistory(messages, Math.max(0, MAX_REQUEST_TOKENS - fixed));
      const trimming = trimmingDecision(messages, compacted);
      if (trimming !== undefined) deps.trace?.onDecision('trimming', trimming);
      await deps.budget?.beforeCall(requestParts(instructions, compacted, toolDefinitions));
      if (typeof deps.model === 'string') await deps.budget?.markSent();
      return { messages: compacted };
    },
    onStepEnd: async (step) => {
      progress.steps += 1;
      progress.lastFinish = step.finishReason;
      await deps.budget?.afterCall(step.usage);
    },
  });
}

export type StreamResult = Awaited<ReturnType<ReturnType<typeof buildAgent>['stream']>>;

export interface StartedTurn {
  readonly result: StreamResult;
  /** The tools the turn runs with, which turning its stream into UI chunks needs. */
  readonly tools: ToolSet;
  /** The steps the turn may take, and how far it has got, for the reason it ended. */
  readonly maxSteps: number;
  readonly progress: () => { steps: number; lastFinish: string | undefined };
}

/**
 * One turn of a conversation: the model answers, reading through the read
 * tools only, up to the lower of the profile's step cap and the tenant's. Every
 * tool call takes its own token for the conversation's instance, so none
 * outlives the call it served. With a budget, each model call is reserved first
 * and a refusal ends the turn.
 */
export async function startTurn(deps: RunTurnDeps, input: TurnInput): Promise<StartedTurn> {
  let generation = input.generation ?? 0;
  const mint = async (signal: AbortSignal | undefined) => {
    const { conversationId } = input;
    const seen = generation;
    try {
      return await deps.mintToken({ key: runKey(conversationId, seen), conversationId }, signal);
    } catch (error) {
      if (!(error instanceof RunLapsed) || deps.advanceRun === undefined) throw error;
      generation = Math.max(generation, await deps.advanceRun(seen));
      return deps.mintToken({ key: runKey(conversationId, generation), conversationId }, signal);
    }
  };
  const read = async (name: string, args: unknown, signal?: AbortSignal) => {
    const { accessToken } = await mint(signal);
    return deps.callTool(accessToken, name, args, signal);
  };
  const { approvals } = deps;
  const mode = approvals === undefined ? 'ask' : (deps.mode ?? 'ask');
  const offered = activeToolsFor(deps.profile, [
    ...assistantTools(deps.tools),
    ...(approvals === undefined ? [] : assistantWriteTools(deps.tools)),
  ]);
  const tools: ToolSet = {
    ...toSdkTools(
      offered,
      read,
      masking(deps),
      approvals === undefined
        ? undefined
        : (name, input, context) => approvals.write(name, input, context, read),
    ),
    [HOWTO_TOOL]: howtoSdkTool(
      once(async (): Promise<HowtoContext> => ({
        holds: await deps.capabilities?.(),
        mode,
        crossTenant: deps.crossTenant === true,
      })),
      masking(deps),
    ),
  };
  deps.trace?.onDecision(
    'narrowing',
    narrowingDecision(
      mode,
      offered.filter((entry) => entry.access === 'read').length,
      offered.filter((entry) => entry.access === 'write').length,
    ),
  );
  const progress: Progress = { steps: 0, lastFinish: undefined };
  const toolApproval =
    approvals === undefined
      ? undefined
      : toolApprovalFor({
          mode: deps.mode ?? 'ask',
          tools: offered,
          read: (name, args, signal) => read(name, args, signal),
          approvals,
          ...(deps.facts === undefined ? {} : { facts: deps.facts }),
          signal: input.signal,
          ...(deps.log === undefined ? {} : { log: deps.log }),
          ...(deps.trace === undefined ? {} : { onDecision: deps.trace.onDecision }),
        });
  const prompt = buildSystemPrompt(
    deps.profile,
    masking(deps)(deps.tenantText),
    mode,
    deps.earlierSignIn === true,
  );
  const agent = buildAgent(
    deps,
    tools,
    await toolDefinitionsText(tools),
    progress,
    toolApproval,
    prompt,
  );
  const earlier = boundHistory(await deps.history(input.conversationId));
  const messages = await convertToModelMessages(
    input.message === undefined ? earlier : [...earlier, input.message],
    { ignoreIncompleteToolCalls: true },
  );
  await deps.trace?.begin(promptHashOf(prompt.static, prompt.tenant));
  return {
    result: await agent.stream({ messages, abortSignal: input.signal }),
    tools,
    maxSteps: stepLimit(deps),
    progress: () => ({ ...progress }),
  };
}

export async function runTurn(deps: RunTurnDeps, input: TurnInput): Promise<StreamResult> {
  return (await startTurn(deps, input)).result;
}
