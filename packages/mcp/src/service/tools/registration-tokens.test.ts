import { listRegistrationTokensResponseSchema } from '@odudu/contracts/admin';
import { describe } from 'vitest';
import { describeReadTool } from '#/testing/conformance';
import { registrationTokenTools } from '#/service/tools/registration-tokens';

function named(name: string) {
  const found = registrationTokenTools.find((tool) => tool.name === name);
  if (found === undefined) throw new Error(`no tool ${name}`);
  return found;
}

describe('registration token tools', () => {
  describeReadTool({
    tool: named('list_registration_tokens'),
    response: listRegistrationTokensResponseSchema,
    pattern: '/admin/tenants/:tenant/registration-tokens',
    paged: true,
  });
});
