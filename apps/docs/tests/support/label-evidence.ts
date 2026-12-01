import ts from 'typescript';
import { DEFINED } from '#docs/tests/support/console-labels.ts';

// The source with its comments blanked, so a label that survives only in a
// comment does not count as rendered. JSX text is left alone: `//` in it is words.
export function withoutComments(source: string, file = 'source.tsx'): string {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const spans: [number, number][] = [];
  const words: [number, number][] = [];
  const collect = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.JsxText) {
      words.push([node.getStart(), node.getEnd()]);
      return;
    }
    for (const range of [
      ...(ts.getLeadingCommentRanges(source, node.getFullStart()) ?? []),
      ...(ts.getTrailingCommentRanges(source, node.getEnd()) ?? []),
    ]) {
      spans.push([range.pos, range.end]);
    }
    ts.forEachChild(node, collect);
  };
  collect(parsed);
  return spans
    .filter(([from]) => !words.some(([start, end]) => from >= start && from < end))
    .sort((a, b) => b[0] - a[0])
    .reduce(
      (text, [from, to]) => text.slice(0, from) + ' '.repeat(to - from) + text.slice(to),
      source,
    );
}
// Markup breaks a line wherever it likes, so a snippet is looked for with every
// run of whitespace read as one space.
export const squeezed = (text: string): string => text.replace(/\s+/gu, ' ');

export function expanded(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`\${${key}}`, value),
    template,
  );
}

// Each snippet is looked for in the one file that renders the control, so a
// word that appears elsewhere in the console cannot stand in for it.
export function evidenceProblems(
  names: Iterable<string>,
  source: (file: string) => string,
): string[] {
  const wrong: string[] = [];
  for (const name of names) {
    const defined = DEFINED[name];
    if (defined === undefined) {
      wrong.push(`${name}: no screen defines it`);
      continue;
    }
    for (const { file, text } of defined.evidence) {
      if (!squeezed(withoutComments(source(file), file)).includes(squeezed(text))) {
        wrong.push(`${name}: ${file} does not hold ${text}`);
      }
    }
    if (defined.expand !== undefined) {
      const { template, values } = defined.expand;
      if (expanded(template, values) !== name) wrong.push(`${name}: expands to something else`);
    }
  }
  return wrong;
}
