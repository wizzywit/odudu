import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUIDANCE_RECORDS as GUIDANCE } from '@odudu/server/src/guidance-records.ts';
import { DEFINED } from '#docs/tests/support/console-labels.ts';
import { DOCS_ROOT } from '#docs/tests/support/dist.ts';
import { evidenceProblems } from '#docs/tests/support/label-evidence.ts';

// The console steps the assistant hands a person name controls and pages of the
// console. A control is a name the docs' label evidence maps to the source that
// renders it, and a page is a route of the console's router, so a label or a
// route the console drops fails here and not in front of a person.
const REPO_ROOT = path.resolve(DOCS_ROOT, '../..');
const read = (file: string): string => readFileSync(path.join(REPO_ROOT, file), 'utf8');

// The routes the router declares, as the paths a record may start from. The
// tenant segment is the parent of them all, so a path is read under it.
const ROUTER = read('apps/admin-console/src/app/router.tsx');
const ROUTES = new Set(
  [...ROUTER.matchAll(/\bpath:\s*'([^']*)'/gu)].map((match) => {
    const route = match[1] ?? '';
    return route.startsWith('/') ? route : `/${route}`;
  }),
);

describe('the controls and pages of the assistant’s console steps', () => {
  it('finds the routes, so a changed router fails rather than passing vacuously', () => {
    expect(ROUTES.size).toBeGreaterThan(20);
    expect(ROUTES).toContain('/sessions');
    expect(ROUTES).toContain('/');
  });

  it('names each control as a name the docs map to the console source', () => {
    const controls = [...new Set(GUIDANCE.flatMap((record) => record.controls))];
    expect(controls.length).toBeGreaterThan(50);
    const unknown = controls.filter((name) => DEFINED[name] === undefined);
    expect(unknown, 'controls with no row in the label evidence').toEqual([]);
    expect(evidenceProblems(controls, read)).toEqual([]);
  });

  it('starts each record from a route of the console', () => {
    for (const record of GUIDANCE)
      expect(ROUTES, `${record.id}: ${record.path}`).toContain(record.path);
  });

  it('fails when the console drops the text of a control, and for a name no screen defines', () => {
    const record = GUIDANCE.find((held) => held.id === 'sessions.end-all');
    const control = record?.controls.at(-1) ?? '';
    const gone = (file: string): string => read(file).replaceAll(control, 'x');
    const found = evidenceProblems([control], gone);
    expect(found.length, control).toBeGreaterThan(0);
    expect(evidenceProblems([control], read)).toEqual([]);
    expect(evidenceProblems(['Create a widget'], read)).toHaveLength(1);
  });
});
