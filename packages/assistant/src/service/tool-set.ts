import { ASSISTANT_WITHHELD, toolVisible, type RegisteredTool } from '@odudu/mcp';
import { writeToolNames } from '#/service/approval-card';
import { crossTenant } from '#/service/conversation-access';

/**
 * The tools a turn may offer: the reads, less those registered as withheld from
 * the assistant. The audit trail is offered, minus its own rows, which the admin
 * API leaves out of an assistant's listing and count.
 */
export function assistantTools(
  tools: readonly RegisteredTool[],
  withheld: object = ASSISTANT_WITHHELD,
): RegisteredTool[] {
  return tools.filter((tool) => tool.access === 'read' && !Object.hasOwn(withheld, tool.routeKey));
}

/** The twelve changes the assistant may propose, each of which waits for the person. */
export function assistantWriteTools(tools: readonly RegisteredTool[]): RegisteredTool[] {
  return tools.filter((tool) => tool.access === 'write' && writeToolNames().has(tool.name));
}

const ASSISTANT_SCOPE = ['mcp:read', 'mcp:write'] as const;

// Reads a person who lacks the capability is not offered at all, rather than
// refused when the model calls them: the trail is the one place the model
// would otherwise be handed a tool whose every answer is a refusal.
const OFFERED_TO_HOLDERS: ReadonlySet<string> = new Set(['list_audit', 'count_audit']);

/**
 * The tools of the turn without the audit reads a person who does not hold
 * `view-audit` could not use. Every other tool is offered as before, and one the
 * person lacks the capability for is refused at the admin API when called. Without
 * a reading of what they hold, nothing is judged.
 */
export function offeredTo(
  tools: readonly RegisteredTool[],
  capabilities: ReadonlySet<string> | null,
): readonly RegisteredTool[] {
  if (capabilities === null) return tools;
  return tools.filter(
    (tool) =>
      !OFFERED_TO_HOLDERS.has(tool.name) || toolVisible(tool, ASSISTANT_SCOPE, capabilities, true),
  );
}

/**
 * The tools a turn is given. The instance-wide reads (the tenant list and its
 * count) have no tenant in their path, and none of them takes a tenant as an
 * argument, so they are offered only to a conversation of the system tenant that
 * acts in it: in another tenant, or in a tenant other than the caller's own, they
 * are left out, as the MCP endpoint leaves them out.
 */
export function toolsFor(
  tools: readonly RegisteredTool[],
  caller: Parameters<typeof crossTenant>[0],
  inSystemTenant: boolean,
): readonly RegisteredTool[] {
  return crossTenant(caller) || !inSystemTenant
    ? tools.filter((tool) => tool.routeKey.includes('/:tenant'))
    : tools;
}
