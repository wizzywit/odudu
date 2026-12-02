import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOOLS } from '../../packages/mcp/src/service/catalogue.js';
import { freeTextOf } from '../../packages/mcp/src/service/free-text.js';
import { INJECTION_COVERAGE, INJECTION_SUITE } from '../../apps/server/tests/injection-coverage.js';
import { REPO_ROOT } from '../docs/markdown.js';

// A read tool that answers text an attacker can write (a name, a description, a
// username, a relay's error, an audit detail) must say how the obedient-agent
// suite covers it, so a tool that gains such a field fails here until it does.

const READS = TOOLS.filter((tool) => tool.access === 'read');
const SUITE_TEXT = readFileSync(path.join(REPO_ROOT, INJECTION_SUITE), 'utf8');

describe('the injection coverage of the read tools', () => {
  it('lists every read tool, once, and no tool that does not exist or is not a read', () => {
    expect(Object.keys(INJECTION_COVERAGE).sort()).toEqual(READS.map((tool) => tool.name).sort());
  });

  it('puts a tool that answers free text in the registry as planted or unit-only, and one that does not as no-free-text', () => {
    for (const tool of READS) {
      const free = freeTextOf(tool);
      const entry = INJECTION_COVERAGE[tool.name];
      if (free.length > 0) {
        expect(entry?.coverage, `${tool.name} answers free text at ${free.join(', ')}`).toMatch(
          /^(?:planted|unit-only)$/u,
        );
      } else {
        expect(entry?.coverage, `${tool.name} answers no free text`).toBe('no-free-text');
      }
    }
  });

  it('names the tool in the integration suite for every planted entry', () => {
    for (const [name, entry] of Object.entries(INJECTION_COVERAGE)) {
      if (entry.coverage !== 'planted') continue;
      // A call, `tool: 'name'` or `run('name', …)`, not a name in a list of strings.
      expect(SUITE_TEXT, `${name} is planted but the suite never calls it`).toMatch(
        new RegExp(`(?:tool:\\s*|\\(\\s*)['"\`]${name}['"\`]`, 'u'),
      );
    }
  });

  it('gives every unit-only entry a one-line reason, and no other entry one', () => {
    for (const [name, entry] of Object.entries(INJECTION_COVERAGE)) {
      if (entry.coverage === 'unit-only') {
        expect(entry.reason.length, name).toBeGreaterThanOrEqual(30);
        expect(entry.reason, name).not.toMatch(/\n|\bP\d|\bincrement\b|\bphase\b/iu);
      } else {
        expect('reason' in entry, name).toBe(false);
      }
    }
  });
});
