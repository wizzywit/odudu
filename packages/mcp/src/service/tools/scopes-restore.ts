import { restoreBuiltinScopesResponseSchema } from '@odudu/contracts/admin';
import { actionTool } from '#/service/action-tool';

export const restoreBuiltinScopesTool = actionTool({
  name: 'restore_builtin_scopes',
  description:
    'Creates each built-in scope the tenant is missing, with the settings a new tenant is given, ' +
    'and answers the names it created, none when none was missing. A scope that exists is not ' +
    'recreated or changed, whoever edited it, and the client assignments and role mappings a ' +
    'deletion took are not brought back. Send idempotency_key. Read list_builtin_scopes first ' +
    'to see which are missing. Refused, creating nothing, when the missing ones would pass the ' +
    'tenant’s scope limits.',
  routeKey: 'POST /admin/tenants/:tenant/scopes/restore-builtins',
  capability: 'manage-tenant',
  fields: {},
  response: restoreBuiltinScopesResponseSchema,
  keyed: true,
  spends: 'create',
});

export const scopeRestoreTools = [restoreBuiltinScopesTool];
