import { EVERY_AREA } from '#/entities/area';
import { tenantPage } from '#/shared/lib/services/address';
import { isRecord, parseJson } from '#/shared/lib/services/json';
import {
  howtoFields,
  howtoLockedHeading,
  howtoMissing,
  howtoNeeds,
  howtoOpen,
} from '#/widgets/assistant-panel/services/wording';
import type {
  HowtoCard,
  HowtoRecord,
  HowtoSegment,
  HowtoVariant,
} from '#/widgets/assistant-panel/types/howto';

// The answer of `console_howto` is this tool's own text inside the data fence
// every tool result is wrapped in; the opening and closing marks are the
// server's, and a value another tenant's data holds cannot spell them.
const FENCE_OPEN = '<tool-data>';
const FENCE_CLOSE = '</tool-data>';

export const HOWTO_TOOL = 'console_howto';

// The contract's rule for a console path, so a value that is not one never becomes an address.
const PATH = /^\/(?:[a-z]+(?:-[a-z]+)*(?:\/[a-z]+(?:-[a-z]+)*)*)?$/u;

const VARIANTS: readonly string[] = ['own-capability', 'act-off', 'cross-tenant'];

function stringsOf(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const strings: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') return null;
    strings.push(entry);
  }
  return strings;
}

function variantOf(value: unknown): HowtoVariant | null {
  if (value === 'own-capability' || value === 'act-off' || value === 'cross-tenant') return value;
  return null;
}

function prepareOf(value: unknown): HowtoRecord['prepare'] | null {
  if (!isRecord(value)) return null;
  if (value.kind === 'link' || value.kind === 'none') return { kind: value.kind };
  const fields = stringsOf(value.fields);
  if (value.kind !== 'form' || fields === null) return null;
  return {
    kind: 'form',
    fields,
    shownOnce: typeof value.shownOnce === 'string' ? value.shownOnce : null,
  };
}

function variantsOf(value: unknown): HowtoRecord['variants'] {
  if (!Array.isArray(value)) return [];
  const read: HowtoRecord['variants'] = [];
  for (const entry of value) {
    const when = isRecord(entry) ? variantOf(entry.when) : null;
    const steps = isRecord(entry) ? stringsOf(entry.steps) : null;
    if (when !== null && steps !== null) read.push({ when, steps });
  }
  return read;
}

function recordOf(value: unknown): HowtoRecord | null {
  if (!isRecord(value)) return null;
  const steps = stringsOf(value.steps);
  const prepare = prepareOf(value.prepare);
  const { id, kind, area, path, needs, reason } = value;
  if (steps === null || prepare === null) return null;
  if (typeof id !== 'string' || typeof area !== 'string' || typeof path !== 'string') return null;
  if (typeof needs !== 'string' || typeof reason !== 'string') return null;
  if (kind !== 'human-only' && kind !== 'not-yet') return null;
  if (!PATH.test(path)) return null;
  const variant = typeof value.variant === 'string' && VARIANTS.includes(value.variant);
  return {
    id,
    kind,
    area,
    path,
    steps,
    needs,
    prepare,
    reason,
    variant: variant ? variantOf(value.variant) : null,
    variants: variantsOf(value.variants),
  };
}

// The records a finished `console_howto` call answered, or null for an output
// that is not one: an error, a cut answer or anything this does not know.
export function readHowto(output: unknown): HowtoRecord[] | null {
  if (typeof output !== 'string') return null;
  if (!output.startsWith(FENCE_OPEN) || !output.endsWith(FENCE_CLOSE)) return null;
  const inner = output.slice(FENCE_OPEN.length, output.length - FENCE_CLOSE.length);
  const parsed = parseJson(inner);
  const items = isRecord(parsed) && isRecord(parsed.data) ? parsed.data.items : null;
  if (!Array.isArray(items)) return null;
  const records = items.map(recordOf);
  return records.every((record) => record !== null) ? records : null;
}

// A step cut at its bold marks: the plain words, and each control name the
// console shows, which the view draws apart.
export function segmentsOf(step: string): HowtoSegment[] {
  return step
    .split('**')
    .map((text, index): HowtoSegment => ({ text, control: index % 2 === 1 }))
    .filter((segment) => segment.text !== '');
}

// The steps for this person: those the record gives for the variant the server
// chose, or its own.
function stepsFor(record: HowtoRecord): string[] {
  const own = record.variants.find((variant) => variant.when === record.variant);
  return own === undefined ? record.steps : own.steps;
}

function pageLabel(path: string, area: string): string {
  return EVERY_AREA.find((candidate) => `/${candidate.path}` === path)?.label ?? area;
}

// The page the steps start from, in the tenant the conversation acts in.
function hrefOf(path: string, pagesIn: string): string | null {
  if (path === '/' || pagesIn === '') return null;
  return `${tenantPage(pagesIn)}${path}`;
}

function preparedOf(prepare: HowtoRecord['prepare']): string | null {
  if (prepare.kind !== 'form') return null;
  const fields = howtoFields(prepare.fields);
  return prepare.shownOnce === null ? fields : `${fields} ${prepare.shownOnce}`;
}

export function howtoCards(records: readonly HowtoRecord[], pagesIn: string): HowtoCard[] {
  return records.map((record) => {
    // A person who lacks the capability is told so and nothing more: the pages
    // and controls of a change beyond their rights are not theirs to learn.
    if (record.variant === 'own-capability') {
      return {
        id: record.id,
        heading: howtoLockedHeading(),
        steps: [],
        note: howtoMissing(record.needs),
        reason: record.reason,
        prepared: null,
        href: null,
        openLabel: '',
      };
    }
    const href = hrefOf(record.path, pagesIn);
    return {
      id: record.id,
      heading: record.area,
      steps: stepsFor(record).map(segmentsOf),
      note: howtoNeeds(record.needs),
      reason: record.reason,
      prepared: preparedOf(record.prepare),
      href,
      openLabel: howtoOpen(pageLabel(record.path, record.area)),
    };
  });
}
