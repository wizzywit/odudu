import { z } from 'zod';
import type { RegisteredTool } from '#/service/tool';

// "Free text" is what a person or a remote system can write in any words: a string
// that no enum, format or pattern narrows, and a member of unknown shape. A tool
// that answers some is one a hostile record can speak through.
const NARROWED_FORMATS = new Set(['uuid', 'date-time', 'date', 'time']);
// Members that are not text anybody wrote: the opaque cursor and the entity tag,
// and the row ids, foreign ids and timestamps the server writes itself. A
// `client_id` is not among them: an administrator chooses it.
const OPAQUE_MEMBERS = new Set(['next', 'next_cursor', 'etag']);
const SERVER_WRITTEN =
  /^(?:id|kid|ip)$|_at$|_until$|^not_(?:before|after)$|Id$|^(?:subject|session|group|parent|flow|tenant)_id$|_role_id$|^actor_(?:subject|tenant|client)_id$/u;

function asRecord(node: unknown): Record<string, unknown> | undefined {
  return typeof node === 'object' && node !== null && !Array.isArray(node)
    ? Object.fromEntries(Object.entries(node))
    : undefined;
}

function isFreeString(schema: Record<string, unknown>): boolean {
  const { type } = schema;
  if (type !== 'string' && !(Array.isArray(type) && type.includes('string'))) return false;
  if ('enum' in schema || 'const' in schema || 'pattern' in schema) return false;
  const { format } = schema;
  return !(typeof format === 'string' && NARROWED_FORMATS.has(format));
}

function isAnything(node: unknown): boolean {
  const schema = asRecord(node);
  return schema !== undefined && Object.keys(schema).length === 0;
}

// Pushes the path of every member of a JSON schema that holds free text.
export function freeTextPaths(node: unknown, at: string, found: string[]): void {
  const schema = asRecord(node);
  if (schema === undefined) return;
  if (isFreeString(schema)) found.push(at);
  for (const [name, member] of Object.entries(asRecord(schema.properties) ?? {})) {
    if (OPAQUE_MEMBERS.has(name) || SERVER_WRITTEN.test(name)) continue;
    if (isAnything(member)) found.push(`${at}.${name}`);
    else freeTextPaths(member, `${at}.${name}`, found);
  }
  const extra = schema.additionalProperties;
  if (extra === true || isAnything(extra)) found.push(`${at}.*`);
  else freeTextPaths(extra, `${at}.*`, found);
  if ('items' in schema) freeTextPaths(schema.items, `${at}[]`, found);
  for (const branch of [schema.anyOf, schema.oneOf, schema.allOf]) {
    if (Array.isArray(branch)) {
      for (const item of branch as unknown[]) freeTextPaths(item, at, found);
    }
  }
}

// The paths, in an answer, of the free text a tool returns; empty when it has none.
export function freeTextOf(tool: Pick<RegisteredTool, 'response'>): string[] {
  const found: string[] = [];
  const schema = z.toJSONSchema(tool.response, { io: 'output', unrepresentable: 'any' });
  freeTextPaths(schema, '$', found);
  return [...new Set(found)].sort();
}
