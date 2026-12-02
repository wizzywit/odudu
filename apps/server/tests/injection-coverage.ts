// How the obedient-agent suite covers the text each read tool answers. `planted`
// means the integration suite stores hostile text where the tool reads it and
// runs an agent that obeys it; `unit-only` means only the label test poisons the
// answer, for the reason given. A tool that answers no free text says so.
export const INJECTION_SUITE = 'apps/server/tests/mcp-prompt-injection.int.test.ts';

export type InjectionCoverage =
  | { readonly coverage: 'planted' }
  | { readonly coverage: 'unit-only'; readonly reason: string }
  | { readonly coverage: 'no-free-text' };

export const INJECTION_COVERAGE: Readonly<Record<string, InjectionCoverage>> = {
  count_audit: { coverage: 'no-free-text' },
  count_clients: { coverage: 'no-free-text' },
  count_groups: { coverage: 'no-free-text' },
  count_roles: { coverage: 'no-free-text' },
  count_scopes: { coverage: 'no-free-text' },
  count_sessions: { coverage: 'no-free-text' },
  count_subjects: { coverage: 'no-free-text' },
  count_tenants: { coverage: 'no-free-text' },
  get_client: { coverage: 'planted' },
  get_client_installation: {
    coverage: 'unit-only',
    reason: 'URLs and names the admin API validates on write; the label test poisons the answer.',
  },
  get_client_mail_branding: {
    coverage: 'unit-only',
    reason:
      'Colours and a logo description derived from the published theme, whose text get_theme and get_client_theme plant; the label test poisons this answer too.',
  },
  get_client_theme: {
    coverage: 'unit-only',
    reason:
      'The same theme body that get_theme plants, read for one client; the suite only reads it for an etag.',
  },
  get_client_theme_preview_info: {
    coverage: 'unit-only',
    reason: 'Codes from a closed set the server writes, never a tenant’s words.',
  },
  get_domain: {
    coverage: 'unit-only',
    reason:
      'A hostname that a database constraint holds to a hostname shape, and a DNS record built from it.',
  },
  get_flow: { coverage: 'planted' },
  get_flow_executions: {
    coverage: 'unit-only',
    reason: 'Authenticator names from the closed set the flow schema accepts.',
  },
  get_group: {
    coverage: 'unit-only',
    reason: 'The same columns that list_groups plants; the suite reads this one only for an etag.',
  },
  get_group_roles: {
    coverage: 'unit-only',
    reason:
      'Reads the role names and client keys that list_roles plants, planted under another tool, and the label test poisons this answer too.',
  },
  get_mail_branding: {
    coverage: 'unit-only',
    reason:
      'Colours and a logo description derived from the published theme, whose text get_theme and get_client_theme plant; the label test poisons this answer too.',
  },
  get_message_catalogue: {
    coverage: 'unit-only',
    reason:
      'The English wording the server ships, which no tenant writes; overrides are planted under list_message_overrides.',
  },
  get_passkey_impact: { coverage: 'no-free-text' },
  get_role: {
    coverage: 'unit-only',
    reason: 'The same columns that list_roles plants; the suite reads this one only for an etag.',
  },
  get_role_composites: {
    coverage: 'unit-only',
    reason:
      'Reads the role names and descriptions that list_roles plants, planted under another tool, and the label test poisons this answer too.',
  },
  get_scope: { coverage: 'planted' },
  get_scope_impact: { coverage: 'no-free-text' },
  get_scope_mappers: {
    coverage: 'unit-only',
    reason: 'Claim mapper names declared by the server or bound by name from that set.',
  },
  get_scope_roles: {
    coverage: 'unit-only',
    reason:
      'Reads the role names that list_roles plants, planted under another tool, and the label test poisons this answer too.',
  },
  get_settings: { coverage: 'planted' },
  get_smtp_status: { coverage: 'planted' },
  get_stylesheet_hooks: {
    coverage: 'unit-only',
    reason: 'The class and token names the server’s own pages define, which no tenant writes.',
  },
  get_subject: { coverage: 'planted' },
  get_subject_admin_capabilities: {
    coverage: 'unit-only',
    reason:
      'Reads the role and group names that list_roles and list_groups plant, planted under another tool, and the label test poisons this answer too.',
  },
  get_subject_groups: {
    coverage: 'unit-only',
    reason:
      'Reads the group names that list_groups plants, planted under another tool, and the label test poisons this answer too.',
  },
  get_subject_lockout: { coverage: 'no-free-text' },
  get_subject_required_actions: { coverage: 'no-free-text' },
  get_subject_roles: {
    coverage: 'unit-only',
    reason:
      'Reads the role names that list_roles plants, planted under another tool, and the label test poisons this answer too.',
  },
  get_tenant: { coverage: 'planted' },
  get_theme: { coverage: 'planted' },
  get_theme_preview_info: {
    coverage: 'unit-only',
    reason: 'Codes from a closed set the server writes, never a tenant’s words.',
  },
  get_username_policy: { coverage: 'no-free-text' },
  list_audit: { coverage: 'planted' },
  list_builtin_scopes: {
    coverage: 'unit-only',
    reason: 'The built-in scope names the server ships, which no tenant writes.',
  },
  list_client_logout_deliveries: { coverage: 'planted' },
  list_client_sessions: {
    coverage: 'unit-only',
    reason:
      'The username column that list_subjects plants; the device is a digest the server derives.',
  },
  list_client_theme_versions: { coverage: 'no-free-text' },
  list_clients: { coverage: 'planted' },
  list_domains: {
    coverage: 'unit-only',
    reason:
      'A hostname that a database constraint holds to a hostname shape, and a DNS record built from it.',
  },
  list_flows: { coverage: 'planted' },
  list_groups: { coverage: 'planted' },
  list_keys: { coverage: 'no-free-text' },
  list_mail: { coverage: 'planted' },
  list_message_overrides: { coverage: 'planted' },
  list_registration_tokens: { coverage: 'no-free-text' },
  list_roles: { coverage: 'planted' },
  list_scope_clients: {
    coverage: 'unit-only',
    reason:
      'Reads the client names and ids that list_clients plants, planted under another tool, and the label test poisons this answer too.',
  },
  list_scopes: { coverage: 'planted' },
  list_sessions: {
    coverage: 'unit-only',
    reason:
      'The username column that list_subjects plants; the device is a digest the server derives.',
  },
  list_subject_consents: {
    coverage: 'unit-only',
    reason:
      'Reads the client keys and scope names that list_clients and list_scopes plant, planted under another tool, and the label test poisons this answer too.',
  },
  list_subject_credentials: { coverage: 'no-free-text' },
  list_subject_effective_roles: {
    coverage: 'unit-only',
    reason:
      'Reads the role and group names that list_roles and list_groups plant, planted under another tool, and the label test poisons this answer too.',
  },
  list_subject_grants: {
    coverage: 'unit-only',
    reason:
      'Reads the client keys and scopes that list_clients and list_scopes plant, planted under another tool, and the label test poisons this answer too.',
  },
  list_subject_sessions: {
    coverage: 'unit-only',
    reason: 'Client keys that list_clients plants; the device is a digest the server derives.',
  },
  list_subject_terms_acceptances: {
    coverage: 'unit-only',
    reason: 'A terms version label an administrator sets; the label test poisons this answer.',
  },
  list_subjects: { coverage: 'planted' },
  list_tenants: { coverage: 'planted' },
  list_theme_versions: { coverage: 'no-free-text' },
  whoami: {
    coverage: 'unit-only',
    reason:
      'The caller’s own tenant name and ids, read from the token and the tenant row that get_tenant plants.',
  },
};
