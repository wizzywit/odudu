import {
  HOWTO_ITEMS_MAX,
  type Guidance,
  type GuidanceVariantKind,
  type HowtoItem,
} from '@odudu/contracts/admin';
import { HUMAN_ONLY, type HumanOnlyGroup } from '#/service/catalogue';
import { NOT_YET } from '#/service/guidance-not-yet';

export type { Guidance, GuidanceVariantKind, HowtoItem };

interface Registered {
  readonly routes: readonly string[];
  readonly guidance: Guidance;
}

/** Every record with the routes it stands for, human-only first. */
export const GUIDANCE_ENTRIES: readonly Registered[] = [
  ...HUMAN_ONLY.map(({ routes, guidance }) => ({ routes, guidance })),
  ...NOT_YET,
];

export const GUIDANCE: readonly Guidance[] = GUIDANCE_ENTRIES.map((entry) => entry.guidance);

export interface GuidanceQuery {
  readonly id?: string | undefined;
  /** An admin route as the catalogue keys it, or its suffix after the tenant. */
  readonly operation?: string | undefined;
  readonly topic?: string | undefined;
}

const TENANT = '/admin/tenants/:tenant';
const STOP = new Set([
  'a',
  'an',
  'the',
  'of',
  'to',
  'for',
  'my',
  'our',
  'in',
  'on',
  'and',
  'or',
  'is',
  'it',
  'this',
  'that',
  'i',
  'me',
  'please',
  'how',
  'do',
  'can',
  'you',
  'want',
  'with',
  'from',
]);

// A word as the lookup compares it: lower case, a plural and a possessive
// dropped, so "person’s sessions" and "session" meet.
function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word;
}

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/gu, '')
    .split(/[^a-z0-9]+/u)
    .filter((word) => word !== '' && !STOP.has(word))
    .map(stem);
}

// A route key from either form a caller may give: the whole key, or the method
// and the path after the tenant.
function routeKey(operation: string): string {
  const trimmed = operation.trim().replace(/\s+/gu, ' ');
  return trimmed.includes('/admin/') ? trimmed : trimmed.replace(/ \/?/u, ` ${TENANT}/`);
}

// The share of the query's words a record must hold: all of one or two, and all
// but one of more, so a topic that names nothing here finds nothing.
const needed = (count: number): number => (count <= 2 ? count : count - 1);

function byTopic(topic: string): Guidance[] {
  const asked = [...new Set(wordsOf(topic))];
  if (asked.length === 0) return [];
  const scored = GUIDANCE.map((record) => {
    const phrases = record.topics.map((phrase) => new Set(wordsOf(phrase)));
    const known = new Set(phrases.flatMap((phrase) => [...phrase]));
    const held = asked.filter((word) => known.has(word));
    const together = phrases.some((phrase) => held.every((word) => phrase.has(word)));
    return { record, score: held.length, together };
  }).filter((row) => row.score >= needed(asked.length));
  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.together) - Number(a.together) ||
        (a.record.id < b.record.id ? -1 : 1),
    )
    .map((row) => row.record);
}

/**
 * The records an id, a route or a few words ask for, at most five, in that
 * order of precision and each once. A query that names nothing known returns
 * nothing.
 */
export function guidanceFor(query: GuidanceQuery): Guidance[] {
  const found: Guidance[] = [];
  const add = (records: readonly Guidance[]): void => {
    for (const record of records) {
      if (!found.some((held) => held.id === record.id)) found.push(record);
    }
  };
  if (query.id !== undefined) add(GUIDANCE.filter((record) => record.id === query.id));
  if (query.operation !== undefined) {
    const key = routeKey(query.operation);
    add(GUIDANCE_ENTRIES.filter((entry) => entry.routes.includes(key)).map((e) => e.guidance));
  }
  if (query.topic !== undefined) add(byTopic(query.topic));
  return found.slice(0, HOWTO_ITEMS_MAX);
}

/** What the server knows of the conversation that decides which steps a person is given. */
export interface HowtoContext {
  /** The capabilities the person holds; absent when the server cannot say. */
  readonly holds?: ReadonlySet<string> | undefined;
  readonly mode: 'ask' | 'act';
  readonly crossTenant: boolean;
}

/**
 * The variant of a record that fits this person and conversation, or none.
 * A missing capability comes first, since no other steps help; the others
 * are named only where the record has steps for them.
 */
export function variantOf(
  record: Guidance,
  context: HowtoContext,
): GuidanceVariantKind | undefined {
  if (context.holds !== undefined && !context.holds.has(record.needs)) return 'own-capability';
  const has = (kind: GuidanceVariantKind): boolean =>
    record.variants?.some((variant) => variant.when === kind) === true;
  if (context.crossTenant && context.mode === 'ask' && has('cross-tenant')) return 'cross-tenant';
  if (context.mode === 'ask' && has('act-off')) return 'act-off';
  return undefined;
}

/** The answer of `console_howto`: the matching records, each with its variant. */
export function howtoItems(query: GuidanceQuery, context: HowtoContext): HowtoItem[] {
  return guidanceFor(query).map((record) => {
    const variant = variantOf(record, context);
    return variant === undefined ? record : { ...record, variant };
  });
}

/** Whether a record exists for the id, which a refusal names. */
export function guidanceExists(id: string): boolean {
  return GUIDANCE.some((record) => record.id === id);
}

/** The id of the record a human-only group is answered with. */
export function guidanceIdOfGroup(group: HumanOnlyGroup): string {
  const found = HUMAN_ONLY.find((entry) => entry.group === group);
  if (found === undefined) throw new Error(`no entry for the group ${group}`);
  return found.guidance.id;
}
