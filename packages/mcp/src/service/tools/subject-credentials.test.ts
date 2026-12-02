import { listCredentialsResponseSchema } from '@odudu/contracts/admin';
import { callTool } from '@odudu-io/mcp-stdio/internal';
import { describe, expect, it } from 'vitest';
import { describeReadTool } from '#/testing/conformance';
import { respondingWith } from '#/testing/fake-caller';
import { subjectCredentialTools } from '#/service/tools/subject-credentials';

const ID = '0192a0a0-0000-7000-8000-000000000001';
const CREDENTIAL_ID = '0192a0a0-0000-7000-8000-0000000000cc';
const CREATED = '2026-01-01T00:00:00.000Z';

function named(name: string) {
  const found = subjectCredentialTools.find((tool) => tool.name === name);
  if (found === undefined) throw new Error(`no tool ${name}`);
  return found;
}

describe('subject credential tools', () => {
  describeReadTool({
    tool: named('list_subject_credentials'),
    response: listCredentialsResponseSchema,
    pattern: '/admin/tenants/:tenant/subjects/:id/credentials',
    input: { id: ID },
    params: { id: ID },
  });

  it('answers type, age, expiry and the recovery-code count, and not the id of a credential', async () => {
    const answer = {
      items: [
        { id: CREDENTIAL_ID, type: 'webauthn', created_at: CREATED },
        { id: CREDENTIAL_ID, type: 'password', created_at: CREATED, expired: true },
        { type: 'recovery-code', created_at: CREATED, recovery_code_count: 7 },
      ],
    };
    const result = await callTool(named('list_subject_credentials'), respondingWith(answer), {
      id: ID,
    });
    expect(result.isError).toBe(false);
    expect(result.structuredContent).toEqual({
      data: {
        items: [
          { type: 'webauthn', created_at: CREATED },
          { type: 'password', created_at: CREATED, expired: true },
          { type: 'recovery-code', created_at: CREATED, recovery_code_count: 7 },
        ],
      },
    });
    expect(JSON.stringify(result)).not.toContain(CREDENTIAL_ID);
  });
});
