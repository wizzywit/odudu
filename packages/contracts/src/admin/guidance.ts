import { z } from 'zod';
import { ADMIN_CAPABILITIES } from '#/admin/whoami';

// What the assistant hands a person for a write it will not make: where in the
// console to do it, the controls to use in order, and why the assistant does
// not do it. The console draws the answer from this shape, so a record holds no
// secret and nothing the model could be asked to repeat.
export const GUIDANCE_KINDS = ['human-only', 'not-yet'] as const;
export const GUIDANCE_VARIANT_KINDS = ['own-capability', 'act-off', 'cross-tenant'] as const;
export const GUIDANCE_STEPS_MIN = 3;
export const GUIDANCE_STEPS_MAX = 7;
export const HOWTO_ITEMS_MAX = 5;

// A name a prefilled field may not carry: a secret is typed by the person.
export const SECRET_FIELD_NAME = /password|secret|token|key/iu;

const line = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((text) => !/[\r\n]/u.test(text), 'one line');

const stepsSchema = z.array(line(400)).min(GUIDANCE_STEPS_MIN).max(GUIDANCE_STEPS_MAX);

const prepareSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('form'),
    fields: z
      .array(line(60).refine((name) => !SECRET_FIELD_NAME.test(name), 'a field of a secret'))
      .min(1)
      .max(12),
    shownOnce: line(200).optional(),
  }),
  z.strictObject({ kind: z.literal('link') }),
  z.strictObject({ kind: z.literal('none') }),
]);

export const guidanceSchema = z.strictObject({
  id: z.string().regex(/^[a-z]+(?:-[a-z]+)*\.[a-z]+(?:-[a-z]+)*$/u),
  kind: z.enum(GUIDANCE_KINDS),
  area: line(80),
  // A console page under the tenant, such as `/sessions`; `/` is its overview.
  path: z.string().regex(/^\/(?:[a-z]+(?:-[a-z]+)*(?:\/[a-z]+(?:-[a-z]+)*)*)?$/u),
  controls: z.array(line(80)).min(1).max(12),
  steps: stepsSchema,
  // The capability the person must hold to make the change themselves.
  needs: z.enum(ADMIN_CAPABILITIES),
  prepare: prepareSchema,
  reason: line(300),
  // Words a person may use for the task, which a free-text lookup matches.
  topics: z.array(line(60)).min(1).max(16),
  variants: z
    .array(z.strictObject({ when: z.enum(GUIDANCE_VARIANT_KINDS), steps: stepsSchema }))
    .max(GUIDANCE_VARIANT_KINDS.length)
    .optional(),
});
export type Guidance = z.infer<typeof guidanceSchema>;
export type GuidanceVariantKind = (typeof GUIDANCE_VARIANT_KINDS)[number];

// One record as `console_howto` answers it, with the variant the server chose
// for this person and conversation. The console draws from this and never from
// the model's words.
export const howtoItemSchema = guidanceSchema.extend({
  variant: z.enum(GUIDANCE_VARIANT_KINDS).optional(),
});
export type HowtoItem = z.infer<typeof howtoItemSchema>;

export const howtoResultSchema = z.strictObject({
  items: z.array(howtoItemSchema).max(HOWTO_ITEMS_MAX),
});
export type HowtoResult = z.infer<typeof howtoResultSchema>;

// What `console_howto` is asked: an id, a route or a few words, at least one.
const asked = (max: number) => z.string().trim().min(1).max(max);
export const howtoInputSchema = z
  .strictObject({
    id: asked(80).optional().describe('The guidance id of a human_only result.'),
    operation: asked(200).optional().describe('An admin route, such as `DELETE /sessions`.'),
    topic: asked(200).optional().describe('A few words naming the task, such as "delete a group".'),
  })
  .refine(
    (input) => input.id !== undefined || input.operation !== undefined || input.topic !== undefined,
    { error: 'give an id, an operation or a topic' },
  );
export type HowtoInput = z.infer<typeof howtoInputSchema>;
