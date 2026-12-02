import { smtpConfigSchema } from '@odudu/contracts/admin';
import { tenantGet, valueTool } from '#/service/read-tool';

// Where the tenant's mail goes, without the relay's login name or whether a
// password is stored: a member the schema does not name is dropped, here and in
// the catalogue's client.
const smtpStatusSchema = smtpConfigSchema.omit({ username: true, password_set: true });

export const smtpTools = [
  valueTool({
    name: 'get_smtp_status',
    description:
      "Says where the tenant's mail goes: whether it has a relay of its own, which relay mail " +
      'goes through ("effective": tenant, deployment or none), its host, port, STARTTLS setting ' +
      'and from address. The relay login and password are never returned.',
    routeKey: tenantGet('/smtp'),
    capability: 'manage-tenant',
    shape: {},
    response: smtpStatusSchema,
  }),
];
