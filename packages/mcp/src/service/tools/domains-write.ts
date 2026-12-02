import { domainSchema } from '@odudu/contracts/admin';
import { z } from 'zod';
import { actionTool } from '#/service/action-tool';
import { contentWriteTool, line } from '#/service/write-tool';

export const createDomainTool = contentWriteTool({
  name: 'create_domain',
  description:
    'Registers a custom domain for the tenant, pending, and answers the DNS TXT record the person ' +
    'must publish to prove they control the host. It does not verify the domain and it does not ' +
    'make it the tenant’s address: sign-in keeps using the address it has until a person ' +
    'activates the domain in the console. Send idempotency_key and the host as a lowercase ' +
    'punycode DNS name. Refused for an IP address, localhost, this server’s own host, a host ' +
    'already registered and a tenant at its limit of domains.',
  routeKey: 'POST /admin/tenants/:tenant/domains',
  capability: 'manage-domains',
  what: 'domain',
  mode: 'create',
  audience: 'assistant',
  fields: {
    host: line(z.string().min(1).max(512)).describe(
      'The host to register, a lowercase punycode DNS name such as login.example.com.',
    ),
  },
  response: domainSchema,
});

export const verifyDomainTool = actionTool({
  name: 'verify_domain',
  description:
    'Looks up the DNS TXT record of one registered domain and verifies the domain when the ' +
    'record holds the challenge; a domain whose record is not published yet stays pending. It ' +
    'never makes the domain the tenant’s address. Answers the domain with its state. A tenant ' +
    'looks a host up at most once every 30 seconds, so a second try within that time is refused ' +
    'with a 429: wait before sending it again.',
  routeKey: 'POST /admin/tenants/:tenant/domains/:id/verify',
  capability: 'manage-domains',
  on: 'domain',
  fields: {},
  response: domainSchema,
  keyed: false,
  spends: 'mutating',
});

export const domainWriteTools = [createDomainTool, verifyDomainTool];
