import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { freeTextOf } from '#/service/free-text';

const of = (response: z.ZodType) => freeTextOf({ response });

describe('freeTextOf', () => {
  it('reads a name as free text', () => {
    expect(of(z.object({ name: z.string() }))).toEqual(['$.name']);
  });

  it('reads a member of unknown shape, and a record of it, as free text', () => {
    expect(
      of(z.object({ items: z.array(z.object({ detail: z.record(z.string(), z.unknown()) })) })),
    ).toEqual(['$.items[].detail.*']);
    expect(of(z.object({ extra: z.unknown() }))).toEqual(['$.extra']);
  });

  it('reads an id, a date, an enum, a pattern, a number and a cursor as not', () => {
    expect(
      of(
        z.object({
          id: z.uuid(),
          at: z.iso.datetime(),
          kind: z.enum(['a', 'b']),
          colour: z.string().regex(/^#[0-9a-f]{6}$/u),
          count: z.number(),
          next: z.string(),
        }),
      ),
    ).toEqual([]);
  });

  it('finds text under a nullable member and a union', () => {
    expect(of(z.object({ note: z.string().nullable() }))).toEqual(['$.note']);
    expect(of(z.object({ value: z.union([z.string(), z.number()]) }))).toEqual(['$.value']);
  });
});
