import type { Guidance } from '@odudu/contracts/admin';
import { brandingTools } from '#/service/tools/branding';
import { clientBrandingTools } from '#/service/tools/client-branding';
import { auditTools } from '#/service/tools/audit';
import { clientMetadataTool } from '#/service/tools/client-metadata';
import { clientTools } from '#/service/tools/clients';
import { consentTools } from '#/service/tools/consents';
import { termsAcceptanceTools } from '#/service/tools/terms-acceptances';
import { domainTools } from '#/service/tools/domains';
import { flowTools } from '#/service/tools/flow';
import { grantTools } from '#/service/tools/grants';
import { groupTools } from '#/service/tools/groups';
import { groupWriteTools } from '#/service/tools/groups-write';
import { keyTools } from '#/service/tools/keys';
import { mailTools } from '#/service/tools/mail';
import { messageOverrideWriteTools } from '#/service/tools/message-overrides-write';
import { registrationTokenTools } from '#/service/tools/registration-tokens';
import { roleTools } from '#/service/tools/roles';
import { roleWriteTools } from '#/service/tools/roles-write';
import { scopeMetadataTool } from '#/service/tools/scope-metadata';
import { scopeCheckTools } from '#/service/tools/scope-checks';
import { scopeTools } from '#/service/tools/scopes';
import { createScopeTool } from '#/service/tools/scopes-write';
import { sessionTools } from '#/service/tools/sessions';
import { settingsTools } from '#/service/tools/settings';
import { settingsWriteTools } from '#/service/tools/settings-write';
import { smtpTools } from '#/service/tools/smtp';
import { subjectCredentialTools } from '#/service/tools/subject-credentials';
import { subjectTools } from '#/service/tools/subjects';
import { themeWriteTools } from '#/service/tools/theme-write';
import { ownTenantTool } from '#/service/tools/tenant';
import { instanceTenantTools } from '#/service/tools/tenants';
import { whoamiTools } from '#/service/tools/whoami';
import { HUMAN_ONLY_GUIDANCE } from '#/service/guidance-human-only';
import { route } from '#/service/route-key';
import { type RegisteredTool } from '#/service/tool';

// Sorted by name so `tools/list` answers in one order whatever the files do.
export const TOOLS: readonly RegisteredTool[] = [
  ...auditTools,
  ...brandingTools,
  ...clientBrandingTools,
  ...clientTools,
  ...consentTools,
  ...termsAcceptanceTools,
  ...domainTools,
  ...flowTools,
  ...grantTools,
  ...groupTools,
  ...groupWriteTools,
  ...keyTools,
  ...mailTools,
  ...messageOverrideWriteTools,
  ...registrationTokenTools,
  ...roleTools,
  ...roleWriteTools,
  ...scopeCheckTools,
  ...scopeTools,
  ...sessionTools,
  ...smtpTools,
  ...settingsTools,
  ...settingsWriteTools,
  ...subjectCredentialTools,
  ...subjectTools,
  ...themeWriteTools,
  ...instanceTenantTools,
  ...whoamiTools,
  clientMetadataTool,
  createScopeTool,
  scopeMetadataTool,
  ownTenantTool,
].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

const R = route;

// `kind` is the route's class in `docs/protocols/mcp-route-classes.md`, and says
// why it is withheld. `denied` and `sensitive` reads are also refused by the
// admin door (`AGENT_DENIED_READS`), as a holder of the bearer could otherwise
// call them; `not-useful` reads the door admits; `content` writes grant nothing
// and have no tool yet; `access-changing`, `credential` and `destructive`
// writes are not offered, and their reason begins with the class.
export type NotToolKind =
  | 'denied'
  | 'sensitive'
  | 'not-useful'
  | 'content'
  | 'access-changing'
  | 'credential'
  | 'destructive';
type Entry = readonly [reason: string, routes: readonly string[], kind: NotToolKind];

const OWNER_APPROVAL = 'not offered to an agent until the owner can approve each call separately';

const WITHHELD: readonly Entry[] = [
  [
    'An agent is refused this read: a whole tenant document in one call, which a person fetches with their own token.',
    [R('GET', '/export')],
    'denied',
  ],
  [
    'An agent is refused this read: the audit trail as one download of up to 10,000 events, which a person fetches with their own token; list_audit pages it.',
    [R('GET', '/audit/export')],
    'denied',
  ],
  [
    'An agent is refused this read: the bytes of an uploaded theme image, which a person fetches with their own token.',
    [R('GET', '/theme/assets/:assetId/content')],
    'denied',
  ],
  [
    'Content write that needs a binary payload and answers nothing an agent can read, so it is not offered; a person uploads a theme image in the console.',
    [R('POST', '/theme/assets')],
    'content',
  ],
  [
    `Access-changing: it creates or changes a person who can sign in, or what is recorded about them (username, email, whether the account is on, profile claims, required actions), which relying parties trust; ${OWNER_APPROVAL}.`,
    [
      R('POST', '/subjects'),
      R('POST', '/subjects/bulk'),
      R('PATCH', '/subjects/:id'),
      R('PATCH', '/subjects/:id/profile'),
      R('PUT', '/subjects/:id/required-actions'),
    ],
    'access-changing',
  ],
  [
    `Access-changing: it sends mail that lets a person prove an address, reset a password or act on their account, so a person who reads it may sign in; ${OWNER_APPROVAL}.`,
    [
      R('POST', '/subjects/:id/password-reset'),
      R('POST', '/subjects/:id/verification'),
      R('POST', '/subjects/:id/actions-email'),
      R('POST', '/smtp/test'),
    ],
    'access-changing',
  ],
  [
    `Access-changing: it grants or removes roles, group membership, defaults, scope mappings or client assignments, which decide what a token carries and who may do what; ${OWNER_APPROVAL}.`,
    [
      R('PUT', '/subjects/:id/roles'),
      R('PUT', '/subjects/:id/groups'),
      R('POST', '/roles/:id/composites'),
      R('DELETE', '/roles/:id/composites/:childId'),
      R('PUT', '/roles/:id/default'),
      R('PUT', '/groups/:id/roles'),
      R('PUT', '/groups/:id/default'),
      R('POST', '/scopes/restore-builtins'),
      R('PUT', '/scopes/:id/roles'),
      R('PUT', '/scopes/:id/mappers'),
      R('PUT', '/scopes/:id/clients/:clientId'),
      R('DELETE', '/scopes/:id/clients/:clientId'),
    ],
    'access-changing',
  ],
  [
    `Access-changing: it changes whether and how people sign in to the tenant (the tenant itself, the sign-in flow, the domains it answers on) or creates another tenant with its own administrators; ${OWNER_APPROVAL}.`,
    [
      R('PATCH', ''),
      R('PUT', '/flow/executions'),
      R('POST', '/flows'),
      R('PUT', '/flows/:id'),
      R('POST', '/flows/:id/make-default'),
      R('POST', '/domains'),
      R('POST', '/domains/:id/verify'),
      R('POST', '/domains/:id/activate'),
      R('POST', '/domains/:id/deactivate'),
      'POST /admin/tenants',
    ],
    'access-changing',
  ],
  [
    `Access-changing: it puts a theme live on the pages where a person types a password or approves an application; ${OWNER_APPROVAL}.`,
    [
      R('POST', '/theme/publish'),
      R('POST', '/theme/versions/:versionId/restore'),
      R('POST', '/clients/:id/theme/publish'),
      R('POST', '/clients/:id/theme/versions/:versionId/restore'),
    ],
    'access-changing',
  ],
  [
    `Credential: it sets a password, or makes a secret, a registration token or key material that is shown once or lets its holder in; ${OWNER_APPROVAL}.`,
    [
      R('POST', '/subjects/:id/password'),
      R('POST', '/clients'),
      R('POST', '/clients/:id/secret'),
      R('POST', '/registration-tokens'),
      R('POST', '/keys'),
    ],
    'credential',
  ],
  [
    `Credential: it sets the mail relay login, or imports a tenant together with secrets; ${OWNER_APPROVAL}.`,
    [R('PUT', '/smtp'), 'POST /admin/tenant-imports'],
    'credential',
  ],
  [
    `Destructive or wide in effect (tenant delete, end every session, clear a lockout, change a signing key): ${OWNER_APPROVAL}.`,
    [
      R('DELETE', ''),
      R('DELETE', '/sessions'),
      R('DELETE', '/subjects/:id/lockout'),
      R('DELETE', '/lockouts'),
      R('POST', '/keys/:id/promote'),
      R('POST', '/keys/:id/retire'),
      R('DELETE', '/keys/:id'),
    ],
    'destructive',
  ],
  [
    `Destructive: it deletes or ends a record, a draft, a grant, a session or a credential, which another call cannot bring back as it was; ${OWNER_APPROVAL}.`,
    [
      R('DELETE', '/subjects/:id'),
      R('DELETE', '/subjects/:id/credentials/:credentialId'),
      R('DELETE', '/subjects/:id/consents/:clientId'),
      R('DELETE', '/subjects/:id/recovery-codes'),
      R('DELETE', '/subjects/:id/sessions'),
      R('DELETE', '/subjects/:id/sessions/:sid'),
      R('DELETE', '/subjects/:id/grants/:clientId'),
      R('DELETE', '/theme/draft'),
      R('DELETE', '/theme'),
      R('DELETE', '/theme/assets/:assetId'),
      R('DELETE', '/clients/:id'),
      R('DELETE', '/clients/:id/theme/draft'),
      R('DELETE', '/clients/:id/theme'),
      R('DELETE', '/clients/:id/grants'),
      R('DELETE', '/registration-tokens/:id'),
      R('DELETE', '/domains/:id'),
      R('DELETE', '/roles/:id'),
      R('DELETE', '/groups/:id'),
      R('DELETE', '/scopes/:id'),
      R('DELETE', '/smtp'),
      R('DELETE', '/flows/:id'),
      R('DELETE', '/agents/:id'),
    ],
    'destructive',
  ],
  [
    'Renders the theme as a page for a browser frame, not data an agent reads.',
    [R('GET', '/theme/preview'), R('GET', '/clients/:id/theme/preview')],
    'not-useful',
  ],
  [
    'Renders a mail template as a page for a browser frame, not data an agent reads.',
    [R('GET', '/mail/preview'), R('GET', '/clients/:id/mail/preview')],
    'not-useful',
  ],
  [
    'Personal data beyond the subject record (the profile claims: birth date, address, phone): get_subject is the read an agent is offered.',
    [R('GET', '/subjects/:id/profile')],
    'sensitive',
  ],
  [
    'Lists the agents running in the tenant, with the user each acts for: not offered to an agent, which reads nothing of the others running beside it.',
    [R('GET', '/agents'), R('GET', '/agents/:id')],
    'sensitive',
  ],
  [
    'Lists the approvals agents asked of their owners, with the words each was asked in: not offered to an agent.',
    [R('GET', '/agent-approvals')],
    'sensitive',
  ],
  [
    "The console assistant's own status and configuration: not offered to an agent, which reads nothing of the assistant that may be running it.",
    [R('GET', '/assistant/status'), R('GET', '/assistant/settings')],
    'sensitive',
  ],
  [
    `Access-changing: it sets the console assistant's own mode, budget and who may read its conversations, which an agent never edits; ${OWNER_APPROVAL}.`,
    [R('PUT', '/assistant/settings')],
    'access-changing',
  ],
  [
    "The caller's own conversations with the console assistant, their list, the latest and an export, which are their owner's alone: not offered to an agent, which reads nothing of the assistant that may be running it.",
    [
      R('GET', '/assistant/conversations'),
      R('GET', '/assistant/last-conversation'),
      R('GET', '/assistant/conversations/:id'),
      R('GET', '/assistant/conversations/:id/export'),
      R('GET', '/assistant/conversations/:id/export/markdown'),
    ],
    'sensitive',
  ],
  [
    'The changes the console assistant proposed to its owner and still waits on, with the state of each target as the server read it: not offered to an agent, which reads nothing of the assistant that may be running it.',
    [R('GET', '/assistant/conversations/:id/approvals')],
    'sensitive',
  ],
  [
    "The console assistant's own calls, which start, feed, stop, switch the mode of and resume a conversation of the signed-in administrator, answer a stream and decide the changes it proposed: not offered to an agent, which starts none and never decides what is asked of its owner.",
    [
      R('POST', '/assistant/conversations'),
      R('POST', '/assistant/conversations/:id/messages'),
      R('POST', '/assistant/conversations/:id/stop'),
      R('POST', '/assistant/conversations/:id/approvals/:approvalId'),
      R('POST', '/assistant/conversations/:id/resume'),
      R('PUT', '/assistant/conversations/:id/mode'),
      R('PUT', '/assistant/conversations/:id/archived'),
      R('POST', '/assistant/conversations/:id/report'),
    ],
    'not-useful',
  ],
  [
    "Destructive: deletes the signed-in administrator's own console assistant conversation, with its messages and trace, and leaves a tombstone; not offered to an agent, which deletes nothing of what the assistant that may be running it holds.",
    [R('DELETE', '/assistant/conversations/:id')],
    'destructive',
  ],
  [
    "What the console assistant's conversations say of the people who used it, and of what it did for them: who asked, when, which tools it called, the tokens, and, where the tenant allows it, the text. Not offered to an agent, which reads nothing of the assistant that may be running it nor of the people who use it.",
    [
      R('GET', '/assistant/activity'),
      R('GET', '/assistant/activity/conversations/:id'),
      R('GET', '/assistant/activity/conversations/:id/promptfoo'),
    ],
    'sensitive',
  ],
  [
    "Answers one subject's id token, access token and userinfo claims, which are personal data, under manage-clients, which does not include view-users; its open claim records have no schema to bound them.",
    [R('GET', '/clients/:id/evaluate')],
    'sensitive',
  ],
];

// Every admin route an MCP tool does not serve, with why. The coverage test
// holds this and TOOLS to the route table both ways.
export const NOT_TOOLS: Readonly<Record<string, string>> = Object.fromEntries(
  WITHHELD.flatMap(([reason, routes]) => routes.map((key) => [key, reason])),
);

export const NOT_TOOL_KINDS: Readonly<Record<string, NotToolKind>> = Object.fromEntries(
  WITHHELD.flatMap(([, routes, kind]) => routes.map((key) => [key, kind])),
);

// Why a read is not a tool. Each is a reason of the read list in ADR 0061.
export const READ_WITHHELD_WHY = [
  'secret-or-one-time-value',
  'binary-download',
  'whole-tenant-download',
  'personal-data-beyond-need',
  'rendered-page',
  'volume-at-scale',
  'assistant-control-plane',
  'injection-surface',
] as const;
export type ReadWithheldWhy = (typeof READ_WITHHELD_WHY)[number];

const ROUTE_CLASSES_DOCUMENT = 'docs/protocols/mcp-route-classes.md';
const READ_DECISION =
  'docs/adr/0061-the-assistants-write-surface-tiers-human-only-operations-and-the-coverage-guard.md';

export interface ReadWithheldEntry {
  readonly routes: readonly string[];
  readonly kind: NotToolKind;
  readonly why: ReadWithheldWhy;
  readonly decision: string;
  readonly note: string;
}

// Every GET route that is not a tool, with the closed reason and the document that
// decided it. `kind` is the route's class in the withheld list above; the coverage
// test holds the two to each other.
export const READ_WITHHELD: readonly ReadWithheldEntry[] = [
  {
    routes: [R('GET', '/export')],
    kind: 'denied',
    why: 'whole-tenant-download',
    decision: ROUTE_CLASSES_DOCUMENT,
    note: 'The whole tenant in one answer, which a person fetches with their own token.',
  },
  {
    routes: [R('GET', '/audit/export')],
    kind: 'denied',
    why: 'volume-at-scale',
    decision: READ_DECISION,
    note: 'Up to 10,000 audit events in one download; list_audit pages the same trail.',
  },
  {
    routes: [R('GET', '/theme/assets/:assetId/content')],
    kind: 'denied',
    why: 'binary-download',
    decision: ROUTE_CLASSES_DOCUMENT,
    note: 'The bytes of an uploaded theme image, which the model cannot read.',
  },
  {
    routes: [
      R('GET', '/theme/preview'),
      R('GET', '/clients/:id/theme/preview'),
      R('GET', '/mail/preview'),
      R('GET', '/clients/:id/mail/preview'),
    ],
    kind: 'not-useful',
    why: 'rendered-page',
    decision: ROUTE_CLASSES_DOCUMENT,
    note: 'A page rendered for a browser frame, not data.',
  },
  {
    routes: [R('GET', '/subjects/:id/profile'), R('GET', '/clients/:id/evaluate')],
    kind: 'sensitive',
    why: 'personal-data-beyond-need',
    decision: ROUTE_CLASSES_DOCUMENT,
    note: 'Profile claims, and the claims a token would carry for one subject.',
  },
  {
    routes: [R('GET', '/agents'), R('GET', '/agents/:id'), R('GET', '/agent-approvals')],
    kind: 'sensitive',
    why: 'assistant-control-plane',
    decision: READ_DECISION,
    note: 'The agents the tenant runs and what they asked of their owners.',
  },
  {
    routes: [
      R('GET', '/assistant/status'),
      R('GET', '/assistant/settings'),
      R('GET', '/assistant/conversations'),
      R('GET', '/assistant/last-conversation'),
      R('GET', '/assistant/conversations/:id'),
      R('GET', '/assistant/conversations/:id/export'),
      R('GET', '/assistant/conversations/:id/export/markdown'),
      R('GET', '/assistant/conversations/:id/approvals'),
      R('GET', '/assistant/activity'),
      R('GET', '/assistant/activity/conversations/:id'),
      R('GET', '/assistant/activity/conversations/:id/promptfoo'),
    ],
    kind: 'sensitive',
    why: 'assistant-control-plane',
    decision: READ_DECISION,
    note: 'The assistant’s own settings, conversations, approvals and activity.',
  },
];

// A read tool whose route is one of these is not offered to the console
// assistant, with the reason and the document that decided it. A read of the
// agent layer or the assistant's own records must be listed here to be a tool at
// all; none is today, because those routes have no tool.
export const ASSISTANT_WITHHELD: Readonly<
  Record<string, { readonly why: ReadWithheldWhy; readonly decision: string }>
> = {};

// Why the console assistant does not make a write itself. Each is the reason of a
// group in ADR 0061, and a group has exactly one.
export const HUMAN_ONLY_WHY = [
  'secret-in-response',
  'secret-in-request',
  'admin-capability-reach',
  'own-session',
  'self-authority',
  'control-plane',
  'tenant-lifecycle',
  'instance-level',
  'binary-body',
  'verified-claims',
] as const;
export type HumanOnlyWhy = (typeof HUMAN_ONLY_WHY)[number];

// The group ids of the human-only table in ADR 0061, with the reason of each.
export const HUMAN_ONLY_GROUPS = {
  'secret-returned': 'secret-in-response',
  'secret-supplied': 'secret-in-request',
  'admin-capability-reach': 'admin-capability-reach',
  'own-session': 'own-session',
  'self-authority': 'self-authority',
  'control-plane': 'control-plane',
  'tenant-lifecycle': 'tenant-lifecycle',
  'instance-level': 'instance-level',
  'binary-body': 'binary-body',
  'verified-claims': 'verified-claims',
} as const satisfies Record<string, HumanOnlyWhy>;
export type HumanOnlyGroup = keyof typeof HUMAN_ONLY_GROUPS;

// Where the decision behind every human-only entry is written.
export const HUMAN_ONLY_DECISION =
  'docs/adr/0061-the-assistants-write-surface-tiers-human-only-operations-and-the-coverage-guard.md';

// A write the console assistant never makes. `routes` are the routes it is
// refused whole; a group decided by the target or by a body field (an
// administrator's role, a verified claim) names none, because its routes are
// tools whose proposals the server refuses per target.
export interface HumanOnlyEntry {
  readonly routes: readonly string[];
  readonly kind: 'human-only';
  readonly why: HumanOnlyWhy;
  readonly group: HumanOnlyGroup;
  readonly note: string;
  readonly decision: string;
  readonly guidance: Guidance;
}

function humanOnly(group: HumanOnlyGroup, routes: readonly string[], note: string): HumanOnlyEntry {
  return {
    routes,
    kind: 'human-only',
    why: HUMAN_ONLY_GROUPS[group],
    group,
    note,
    decision: HUMAN_ONLY_DECISION,
    guidance: HUMAN_ONLY_GUIDANCE[group],
  };
}

const CONVERSATIONS = '/assistant/conversations';

export const HUMAN_ONLY: readonly HumanOnlyEntry[] = [
  humanOnly(
    'secret-returned',
    [
      R('POST', '/clients/:id/secret'),
      R('POST', '/registration-tokens'),
      R('POST', '/subjects/:id/password'),
    ],
    'The answer is a one-time secret, which would pass through the model, its stored messages, the trace, an export and the provider.',
  ),
  humanOnly(
    'secret-supplied',
    [R('PUT', '/smtp')],
    'The relay password would arrive through the chat, and a redirected relay captures every mailed link.',
  ),
  humanOnly(
    'admin-capability-reach',
    [],
    'Decided on the server for each target that reaches an administrator capability, through composites and group ancestors; the owner and any administrator are never a target.',
  ),
  humanOnly(
    'own-session',
    [R('DELETE', '/sessions')],
    'The route has no way to spare the approver’s own session, so it would end the run.',
  ),
  humanOnly(
    'self-authority',
    [R('PUT', '/assistant/settings')],
    'The assistant’s own mode, budget and write allowance are the administrator’s alone.',
  ),
  humanOnly(
    'control-plane',
    [
      R('POST', CONVERSATIONS),
      R('PUT', `${CONVERSATIONS}/:id/archived`),
      R('DELETE', `${CONVERSATIONS}/:id`),
      R('POST', `${CONVERSATIONS}/:id/messages`),
      R('POST', `${CONVERSATIONS}/:id/stop`),
      R('POST', `${CONVERSATIONS}/:id/approvals/:approvalId`),
      R('POST', `${CONVERSATIONS}/:id/resume`),
      R('PUT', `${CONVERSATIONS}/:id/mode`),
      R('POST', `${CONVERSATIONS}/:id/report`),
    ],
    'The decision on an approval, and the controls around it, must not be reachable by the model.',
  ),
  humanOnly(
    'tenant-lifecycle',
    [R('PATCH', ''), R('DELETE', '')],
    'Disabling a tenant ends every session, the conversation’s included, and deleting it loses the tenant.',
  ),
  humanOnly(
    'instance-level',
    ['POST /admin/tenants', 'POST /admin/tenant-imports'],
    'There is no tenant to bind a grant to, and an import answers fresh secrets once. Offered once the assistant has a door at the instance level.',
  ),
  humanOnly(
    'binary-body',
    [R('POST', '/theme/assets')],
    'The body is a raw image, which the model has no bytes of.',
  ),
  humanOnly(
    'verified-claims',
    [],
    'The email and phone verified flags are set only by the mailed link, because relying parties trust them.',
  ),
];

// The writes the MCP endpoint withholds that the console assistant does not make
// yet and that are not human-only. Each is placed when a tool serves it, and the
// entry is deleted in that same change; the list is gone when none is left.
export const UNPLACED_WRITES: readonly string[] = [
  R('POST', '/subjects'),
  R('POST', '/subjects/bulk'),
  R('PATCH', '/subjects/:id'),
  R('PATCH', '/subjects/:id/profile'),
  R('PUT', '/subjects/:id/required-actions'),
  R('POST', '/subjects/:id/password-reset'),
  R('POST', '/subjects/:id/verification'),
  R('POST', '/subjects/:id/actions-email'),
  R('POST', '/smtp/test'),
  R('PUT', '/subjects/:id/roles'),
  R('PUT', '/subjects/:id/groups'),
  R('POST', '/roles/:id/composites'),
  R('DELETE', '/roles/:id/composites/:childId'),
  R('PUT', '/roles/:id/default'),
  R('PUT', '/groups/:id/roles'),
  R('PUT', '/groups/:id/default'),
  R('POST', '/scopes/restore-builtins'),
  R('PUT', '/scopes/:id/roles'),
  R('PUT', '/scopes/:id/mappers'),
  R('PUT', '/scopes/:id/clients/:clientId'),
  R('DELETE', '/scopes/:id/clients/:clientId'),
  R('PUT', '/flow/executions'),
  R('POST', '/flows'),
  R('PUT', '/flows/:id'),
  R('POST', '/flows/:id/make-default'),
  R('POST', '/domains'),
  R('POST', '/domains/:id/verify'),
  R('POST', '/domains/:id/activate'),
  R('POST', '/domains/:id/deactivate'),
  R('POST', '/theme/publish'),
  R('POST', '/theme/versions/:versionId/restore'),
  R('POST', '/clients/:id/theme/publish'),
  R('POST', '/clients/:id/theme/versions/:versionId/restore'),
  R('POST', '/clients'),
  R('POST', '/keys'),
  R('DELETE', '/subjects/:id/lockout'),
  R('DELETE', '/lockouts'),
  R('POST', '/keys/:id/promote'),
  R('POST', '/keys/:id/retire'),
  R('DELETE', '/keys/:id'),
  R('DELETE', '/subjects/:id'),
  R('DELETE', '/subjects/:id/credentials/:credentialId'),
  R('DELETE', '/subjects/:id/consents/:clientId'),
  R('DELETE', '/subjects/:id/recovery-codes'),
  R('DELETE', '/subjects/:id/sessions'),
  R('DELETE', '/subjects/:id/sessions/:sid'),
  R('DELETE', '/subjects/:id/grants/:clientId'),
  R('DELETE', '/theme/draft'),
  R('DELETE', '/theme'),
  R('DELETE', '/theme/assets/:assetId'),
  R('DELETE', '/clients/:id'),
  R('DELETE', '/clients/:id/theme/draft'),
  R('DELETE', '/clients/:id/theme'),
  R('DELETE', '/clients/:id/grants'),
  R('DELETE', '/registration-tokens/:id'),
  R('DELETE', '/domains/:id'),
  R('DELETE', '/roles/:id'),
  R('DELETE', '/groups/:id'),
  R('DELETE', '/scopes/:id'),
  R('DELETE', '/smtp'),
  R('DELETE', '/flows/:id'),
  R('DELETE', '/agents/:id'),
];
