import { guidanceFor, guidanceIdOfGroup, type HumanOnlyGroup } from '@odudu/mcp';

export const HOWTO_TOOL = 'console_howto';

// The record a change that reaches an administrator capability is answered with.
export const ADMIN_REACH_GUIDANCE = guidanceIdOfGroup('admin-capability-reach');

/**
 * What the model reads when a change is one the assistant never makes: the id of
 * the record that holds the steps, and the reason in one line. The panel draws
 * the steps from `console_howto`, not from anything the model writes.
 */
export function humanOnlyResult(guidanceId: string): {
  error: { kind: 'human_only'; guidance_id: string; reason: string; title: string; detail: string };
} {
  const reason = guidanceFor({ id: guidanceId })[0]?.reason ?? '';
  return {
    error: {
      kind: 'human_only',
      guidance_id: guidanceId,
      reason,
      title: 'The change was not made',
      detail:
        'This is a change the assistant never makes, so nothing was changed. Call console_howto with ' +
        'this guidance_id and tell the person they can make it in the console; the steps are shown to them.',
    },
  };
}

/** The reason a proposal of this kind is refused, which names the record to ask for. */
export function humanOnlyDenial(group: HumanOnlyGroup, base: string): string {
  return `${base} Call ${HOWTO_TOOL} with id "${guidanceIdOfGroup(group)}" so the person is shown the steps.`;
}
