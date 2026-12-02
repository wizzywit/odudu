import { smtpConfigSchema } from '@odudu/contracts/admin';
import { callTool } from '@odudu-io/mcp-stdio/internal';
import { describe, expect, it } from 'vitest';
import { describeReadTool } from '#/testing/conformance';
import { respondingWith } from '#/testing/fake-caller';
import { smtpTools } from '#/service/tools/smtp';

function named(name: string) {
  const found = smtpTools.find((tool) => tool.name === name);
  if (found === undefined) throw new Error(`no tool ${name}`);
  return found;
}

describe('smtp tools', () => {
  describeReadTool({
    tool: named('get_smtp_status'),
    response: smtpConfigSchema,
    pattern: '/admin/tenants/:tenant/smtp',
    text: ['host'],
  });

  it('answers where mail goes, and never the relay login or whether a password is set', async () => {
    const answer = {
      configured: true,
      host: 'smtp.example.com',
      port: 587,
      from_address: 'no-reply@example.com',
      username: 'relay-login-name',
      password_set: true,
      starttls: true,
      effective: 'tenant',
    };
    const result = await callTool(named('get_smtp_status'), respondingWith(answer), {});
    expect(result.structuredContent).toEqual({
      data: {
        configured: true,
        host: 'smtp.example.com',
        port: 587,
        from_address: 'no-reply@example.com',
        starttls: true,
        effective: 'tenant',
      },
    });
    expect(JSON.stringify(result)).not.toContain('relay-login-name');
    expect(JSON.stringify(result)).not.toContain('password');
  });
});
