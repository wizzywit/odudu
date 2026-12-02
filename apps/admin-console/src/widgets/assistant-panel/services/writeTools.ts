// The changes the assistant can propose, by tool, so a step that finished or was
// refused can be told apart from a read. A test holds this to the server's list.
export const WRITE_TOOLS: ReadonlySet<string> = new Set([
  'update_client_metadata',
  'update_scope_metadata',
  'update_role_description',
  'update_group_description',
  'create_role',
  'create_group',
  'create_scope',
  'update_tenant_text_settings',
  'set_message_override',
  'clear_message_override',
  'update_theme_draft',
  'update_client_theme_draft',
  'create_domain',
  'verify_domain',
  'send_verification',
  'send_password_reset',
  'send_actions_email',
  'create_flow',
  'restore_builtin_scopes',
  'test_mail_relay',
]);
