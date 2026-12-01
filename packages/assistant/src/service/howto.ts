import { howtoInputSchema, type HowtoInput } from '@odudu/contracts/admin';
import { howtoItems, type HowtoContext } from '@odudu/mcp';
import { tool } from 'ai';
import { HOWTO_TOOL } from '#/service/human-only';
import { fenceToolOutput } from '#/service/tool-bridge';

export { HOWTO_TOOL };

const HOWTO_DESCRIPTION =
  'Answers how a person makes a change in the console themselves, for anything outside the changes ' +
  'you may propose and whenever a result says human_only. Give an id (such as the guidance_id of a ' +
  'human_only result), a route as `METHOD /path`, or a few words naming the task. It returns up to ' +
  'five records of steps; the console shows them to the person as a numbered list with a button to the ' +
  'page, so do not repeat the steps at length. It never returns a secret, and you must never ask for ' +
  'or repeat one.';

/** The answer to one call, from what the server knows of the conversation. */
export function howtoResult(
  input: HowtoInput,
  context: HowtoContext,
): { data: { items: ReturnType<typeof howtoItems> } } {
  return { data: { items: howtoItems(input, context) } };
}

/** The tool as the model is given it: read-only, with no door and no approval. */
export function howtoSdkTool(
  context: () => Promise<HowtoContext>,
  mask?: (text: string) => string,
) {
  return tool({
    description: HOWTO_DESCRIPTION,
    inputSchema: howtoInputSchema,
    execute: async (input) => fenceToolOutput(howtoResult(input, await context()), mask),
  });
}
