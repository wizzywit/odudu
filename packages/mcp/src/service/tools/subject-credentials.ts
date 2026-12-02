import { credentialSchema } from '@odudu/contracts/admin';
import { z } from 'zod';
import { idField, tenantGet, valueTool } from '#/service/read-tool';

// What the tool answers is narrower than the route: a member the schema does
// not name is dropped, here and in the catalogue's client, so the credential's
// own id, which a removal names, never reaches the model.
const maskedCredentialsSchema = z.object({
  items: z.array(credentialSchema.omit({ id: true })),
});

export const subjectCredentialTools = [
  valueTool({
    name: 'list_subject_credentials',
    description:
      'Lists how one subject signs in: for each credential its type (password, totp, webauthn or ' +
      'recovery-code), when it was made and, for a password, whether it has expired; recovery ' +
      'codes are one entry with the number still unspent. No secret, hash or credential id is returned.',
    routeKey: tenantGet('/subjects/:id/credentials'),
    capability: 'view-users',
    shape: { id: idField('subject') },
    pathParams: ['id'],
    response: maskedCredentialsSchema,
  }),
];
