import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFINED } from '#docs/tests/support/console-labels.ts';
import { DOCS_ROOT } from '#docs/tests/support/dist.ts';
import { evidenceProblems, withoutComments } from '#docs/tests/support/label-evidence.ts';

const REPO = path.resolve(DOCS_ROOT, '../..');
const CONTENT = path.join(DOCS_ROOT, 'content/en');
const CONSOLE_PAGES = readdirSync(path.join(CONTENT, 'admin-console')).map(
  (name) => `admin-console/${name}`,
);
const PAGES = ['quick-start/index.mdx', ...CONSOLE_PAGES];

const read = (file: string): string => readFileSync(path.join(REPO, file), 'utf8');

const problems = (source: (file: string) => string): string[] =>
  evidenceProblems(Object.keys(DEFINED), source);

function quotedIn(page: string): string[] {
  const prose = readFileSync(path.join(CONTENT, page), 'utf8').replace(
    /^(`{3,})[\s\S]*?^\1$/gmu,
    '',
  );
  return [...prose.matchAll(/\*\*([^*]+)\*\*/gu)].map((match) => match[1] ?? '');
}

const quoted = (): string[] => PAGES.flatMap(quotedIn);

describe('the names the pages quote from the console', () => {
  it('finds the names, so a changed quotation mark fails rather than passing vacuously', () => {
    expect(quotedIn('quick-start/index.mdx').length).toBeGreaterThan(15);
    for (const page of CONSOLE_PAGES.filter((name) => name !== 'admin-console/index.md')) {
      expect(quotedIn(page).length, page).toBeGreaterThan(3);
    }
  });

  it('are each in the table, so a new quotation is read against its screen', () => {
    const missing = PAGES.flatMap((page) =>
      quotedIn(page)
        .filter((name) => DEFINED[name] === undefined)
        .map((name) => `${page}: ${name}`),
    );
    expect(missing).toEqual([]);
  });

  it('are each defined where the table says, by exactly that text', () => {
    expect(problems(read)).toEqual([]);
  });

  it('lists no name the pages do not quote', () => {
    const names = new Set(quoted());
    expect(Object.keys(DEFINED).filter((name) => !names.has(name))).toEqual([]);
  });

  it('fails when the console renames a control, and for a name no screen defines', () => {
    const renamed = (file: string): string =>
      file.endsWith('NewClientPage.tsx')
        ? read(file).replace('label="Kind"', 'label="Type"')
        : read(file);
    expect(problems(renamed).filter((problem) => problem.startsWith('Kind:'))).toHaveLength(1);
    expect(problems(read)).toEqual([]);
    expect(DEFINED['Create a widget']).toBeUndefined();
  });

  it('does not count a label that survives only in a comment', () => {
    const only = (file: string): string =>
      file.endsWith('NewClientPage.tsx')
        ? read(file).replace('label="Kind"', '// label="Kind"')
        : read(file);
    expect(problems(only).filter((problem) => problem.startsWith('Kind:'))).toHaveLength(1);
    expect(withoutComments('const a = "x"; // "y"\n/* "z" */ const b = <p>// "w"</p>;')).toContain(
      '// "w"',
    );
  });
});
