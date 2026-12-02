import type { AdminCapability } from '@odudu/protocol-admin';
import { z } from 'zod';
import { cleanData, type CleanStats } from '@odudu-io/mcp-stdio/internal';
import { defineTool } from '#/service/define-tool';
import { DATA_NOTICE, idField } from '#/service/read-tool';
import type { AdminCaller, AdminRequestSpec, RegisteredTool } from '#/service/tool';
import {
  bodyOf,
  idempotencyKeyField,
  REFUSED,
  RESERVED_ARGUMENTS,
  refusedAs,
  stringOf,
  UNKNOWN,
} from '#/service/write-tool';

// What a tool that only starts something answers when the admin API answers
// nothing: the call was accepted, and what it started happens elsewhere.
const QUEUED = z.object({ queued: z.literal(true) });

export interface ActionToolConfig<F extends z.ZodRawShape> {
  readonly name: string;
  readonly description: string;
  readonly routeKey: string;
  readonly capability: AdminCapability;
  // The kind of record the id in the path names, where the route has one.
  readonly on?: string;
  // The body members the call may send, as the door's entry for the route names them.
  readonly fields: F;
  // What the admin API answers; left out, it answers no body and the tool says `queued`.
  readonly response?: z.ZodType;
  // A POST the admin API accepts a key on is sent with one the model chose, so
  // that a retry makes one thing; one it refuses a key on is sent with none.
  readonly keyed: boolean;
  readonly spends: 'create' | 'mutating';
  readonly refusal?: string;
}

function methodOf(routeKey: string): 'POST' {
  if (!routeKey.startsWith('POST ')) throw new Error('an action tool is a POST');
  return 'POST';
}

// A POST that starts something or adds a row, which no etag guards and which
// takes no body but the named members. It is the assistant's alone: a person
// approves each call before it is made.
export function actionTool<F extends z.ZodRawShape>(cfg: ActionToolConfig<F>): RegisteredTool {
  const names = Object.keys(cfg.fields);
  if (names.some((name) => RESERVED_ARGUMENTS.includes(name))) {
    throw new Error(`a field is named as a reserved argument (${RESERVED_ARGUMENTS.join(', ')})`);
  }
  const method = methodOf(cfg.routeKey);
  const pattern = cfg.routeKey.slice(cfg.routeKey.indexOf(' ') + 1);
  const input = z.strictObject({
    ...(cfg.keyed ? { idempotency_key: idempotencyKeyField } : {}),
    ...(cfg.on === undefined ? {} : { id: idField(cfg.on) }),
    ...cfg.fields,
  });
  const output = z.object({
    data: cfg.response ?? QUEUED,
    truncated: z.literal(true).optional(),
  });
  const refusal = cfg.refusal ?? REFUSED;
  return defineTool({
    name: cfg.name,
    description: `${cfg.description} ${UNKNOWN} ${DATA_NOTICE}`,
    routeKey: cfg.routeKey,
    capability: cfg.capability,
    access: 'write',
    spends: cfg.spends,
    bodyFields: names,
    audience: 'assistant',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    input,
    response: cfg.response ?? z.void(),
    output,
    run: async (caller: AdminCaller, args) => {
      const body = bodyOf(names, args);
      const spec: AdminRequestSpec = {
        method,
        pattern,
        params: cfg.on === undefined ? {} : { id: stringOf(args, 'id') },
        query: {},
        ...(Object.keys(body).length === 0 ? {} : { body }),
        ...(cfg.keyed ? { idempotencyKey: stringOf(args, 'idempotency_key') } : { unkeyed: true }),
      };
      const result = await caller.call(spec);
      if (result.status < 200 || result.status >= 300) {
        throw refusedAs(result, refusal, refusal);
      }
      if (cfg.response === undefined) return { data: { queued: true as const } };
      const stats: CleanStats = { truncated: false };
      const data = cfg.response.parse(cleanData(cfg.response.parse(result.body), stats));
      return { data, ...(stats.truncated ? { truncated: true as const } : {}) };
    },
  });
}
