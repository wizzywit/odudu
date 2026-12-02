import {
  linkedActionSchema,
  subjectDetailSchema,
  testSmtpResponseSchema,
  whoamiResponseSchema,
} from '@odudu/contracts/admin';
import { z } from 'zod';
import { problemOf } from '@odudu-io/mcp-stdio/internal';
import { actionTool } from '#/service/action-tool';
import { defineTool } from '#/service/define-tool';
import { DATA_NOTICE, idField } from '#/service/read-tool';
import { ToolProblem, type AdminCaller, type AdminResult } from '#/service/tool';
import { line, REFUSED, UNKNOWN } from '#/service/write-tool';

const CLIENT_ID = line(z.string().min(1).max(255))
  .optional()
  .describe(
    'The client_id the link returns to when it is finished, one of the tenant’s clients; leave ' +
      'it out for the console’s own page.',
  );

const REDIRECT_URI = line(z.string().min(1).max(2_048))
  .optional()
  .describe(
    'The one registered redirect URI of that client to return to; only a client with more than ' +
      'one needs to name it.',
  );

const RETURN_TO = { client_id: CLIENT_ID, redirect_uri: REDIRECT_URI };

const NO_LINK =
  'The link is mailed to the address the person has on record and is never in the answer. A 409 ' +
  'says the person has no email address, or that the tenant has no mail relay and the mail would ' +
  'only be logged.';

export const sendVerificationTool = actionTool({
  name: 'send_verification',
  description:
    'Mails one person a fresh link that verifies the email address they have. The address counts ' +
    `as verified only when the person follows the link. Send idempotency_key and the id. ${NO_LINK}`,
  routeKey: 'POST /admin/tenants/:tenant/subjects/:id/verification',
  capability: 'manage-users',
  on: 'subject',
  fields: RETURN_TO,
  keyed: true,
  spends: 'mutating',
});

export const sendPasswordResetTool = actionTool({
  name: 'send_password_reset',
  description:
    'Mails one person the link that lets them choose a new password. It changes nothing until ' +
    'the person follows the link, and it neither sets a password nor ends a session. Send ' +
    `idempotency_key and the id. ${NO_LINK} A 409 also says when the tenant has password reset ` +
    'switched off.',
  routeKey: 'POST /admin/tenants/:tenant/subjects/:id/password-reset',
  capability: 'manage-users',
  on: 'subject',
  fields: RETURN_TO,
  keyed: true,
  spends: 'mutating',
});

export const sendActionsEmailTool = actionTool({
  name: 'send_actions_email',
  description:
    'Mails one person a link that takes them through the actions named: update-password, ' +
    'configure-totp, configure-passkey and generate-recovery-codes. Following it sets a new ' +
    'password where update-password is named, and owes the rest at the next sign-in; the link ' +
    `alone never enrols a factor. Send idempotency_key, the id and at least one action. ${NO_LINK}`,
  routeKey: 'POST /admin/tenants/:tenant/subjects/:id/actions-email',
  capability: 'manage-users',
  on: 'subject',
  fields: {
    actions: z
      .array(linkedActionSchema)
      .min(1)
      .max(linkedActionSchema.options.length)
      .describe('The actions the link takes the person through, each named once.'),
    ...RETURN_TO,
  },
  keyed: true,
  spends: 'mutating',
});

const WHOAMI = '/admin/tenants/:tenant/whoami';
const SUBJECT = '/admin/tenants/:tenant/subjects/:id';
const TEST = '/admin/tenants/:tenant/smtp/test';

const NO_ADDRESS = new ToolProblem(
  'mcp:no_address',
  'There is no address to send the test message to',
  409,
  'The signed-in administrator has no email address on record, so no test message was sent. ' +
    'Tell the person to add an address to their own account and ask again.',
);

const OWN_ADDRESS_UNREADABLE =
  'The signed-in administrator’s own address could not be read in this tenant, so no test ' +
  'message was sent. Reading it needs view-users, and an administrator of another tenant has ' +
  'no record here. Tell the person to send the test message from the Email page of the console.';

function readFailed(result: AdminResult): ToolProblem {
  const problem = problemOf(result);
  return new ToolProblem(problem.problemType, problem.title, result.status, OWN_ADDRESS_UNREADABLE);
}

// The address the test message goes to is the signed-in administrator's own, read
// here from the admin API, so that nothing a model sends can name a recipient.
async function ownAddress(caller: AdminCaller): Promise<string> {
  const me = await caller.call({
    method: 'GET',
    pattern: WHOAMI,
    params: {},
    query: {},
    asWriter: true,
  });
  if (me.status !== 200) throw readFailed(me);
  const { subjectId } = whoamiResponseSchema.parse(me.body);
  const read = await caller.call({
    method: 'GET',
    pattern: SUBJECT,
    params: { id: subjectId },
    query: {},
    asWriter: true,
  });
  if (read.status !== 200) throw readFailed(read);
  const { email } = subjectDetailSchema.parse(read.body);
  if (email === null) throw NO_ADDRESS;
  return email;
}

export const testMailRelayTool = defineTool({
  name: 'test_mail_relay',
  description:
    'Sends one test message through the tenant’s mail relay to the signed-in administrator’s own ' +
    'address, which the server reads itself: the tool takes no recipient. It reports whether the ' +
    'relay accepted the message, and a failure comes with one fixed sentence for what failed, ' +
    'never the relay’s own words. Optionally dresses the message as one client’s mail. Needs ' +
    'view-users to read the administrator’s own address, and fails for an administrator with ' +
    `none on record or an administrator of another tenant. ${UNKNOWN} ${DATA_NOTICE}`,
  routeKey: 'POST /admin/tenants/:tenant/smtp/test',
  capability: 'manage-tenant',
  access: 'write',
  spends: 'mutating',
  bodyFields: ['client_id'],
  audience: 'assistant',
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  input: z.strictObject({
    client_id: idField('client')
      .optional()
      .describe('A client whose mail look the message wears; leave it out for the tenant’s own.'),
  }),
  response: testSmtpResponseSchema,
  output: z.object({ data: testSmtpResponseSchema }),
  run: async (caller, args) => {
    const to = await ownAddress(caller);
    const result = await caller.call({
      method: 'POST',
      pattern: TEST,
      params: {},
      query: {},
      body: { to, ...(args.client_id === undefined ? {} : { client_id: args.client_id }) },
      unkeyed: true,
    });
    if (result.status < 200 || result.status >= 300) {
      const problem = problemOf(result);
      if (result.status === 403 && problem.detail === 'insufficient_scope') {
        throw new ToolProblem(problem.problemType, problem.title, 403, REFUSED);
      }
      throw problem;
    }
    return { data: testSmtpResponseSchema.parse(result.body) };
  },
});

export const mailWriteTools = [
  sendActionsEmailTool,
  sendPasswordResetTool,
  sendVerificationTool,
  testMailRelayTool,
];
