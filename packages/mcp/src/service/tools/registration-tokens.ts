import {
  listRegistrationTokensQuerySchema,
  listRegistrationTokensResponseSchema,
} from '@odudu/contracts/admin';
import { pageShape, pageTool, tenantGet } from '#/service/read-tool';

// The route's own answer carries no token and no hash (`registrationTokenSchema`),
// so nothing here needs cutting; the one body that holds a token is the mint's.
export const registrationTokenTools = [
  pageTool({
    name: 'list_registration_tokens',
    description:
      'Lists the registration tokens clients may still register with, one page at a time: ' +
      "each one's id, the uses it has left, when it was made and when it expires. The token " +
      'itself is never returned.',
    routeKey: tenantGet('/registration-tokens'),
    capability: 'manage-clients',
    shape: { ...listRegistrationTokensQuerySchema.shape, ...pageShape },
    response: listRegistrationTokensResponseSchema,
  }),
];
