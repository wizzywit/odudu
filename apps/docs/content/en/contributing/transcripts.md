---
title: How the transcripts are captured and checked
description: How the recorded request, admin and console transcripts were captured against running stacks, and the tests that keep them true to the server.
---

# How the transcripts are captured and checked

The transcripts under [Reference](../reference/transcripts/index.md) are real
output. This page holds what a contributor needs to know about how each set was
captured: the stacks, the commits, the conventions that keep a transcript honest, and
the tests that read them.

## Request path transcripts

Every endpoint Odudu serves today, what a client does with each answer, and
what happens on each way a request can go wrong. Every command below was run
and every response is the one that came back. Unless a block says otherwise
the run was against the compose stack (`infra/docker/compose.yaml`); the
bootstrap and a full authorization-code exchange were additionally run in
each of the other two ways of running the server, which
[Pick how you are running it](../reference/transcripts/request-paths/bootstrap.md#pick-how-you-are-running-it) sets out.

Every command is written against `http://localhost:3000`, the port the compose
file publishes by default. A block that was captured on a stack publishing
another port says so in the command itself, and the port in its output is that
stack's: the blocks re-run for the sign-in refusal message, the passkey
button's spacing and the throttle page ran on the project `odudu-17h` on port
`3171`, built from the branch commit `a92240a1` plus the documentation, started
with `ODUDU_THROTTLE_LIMIT=1000 ODUDU_LOGIN_THROTTLE_LIMIT=1000` unless a
block says otherwise.

The `content-security-policy` lines in these guides gained `style-src 'self';
font-src 'self'; img-src 'self'` when pages began linking a same-origin
stylesheet (ADR 0029's amendment). Each page kind was checked against a live
stack on that change (the authorization form, an error page, the logout
confirmation, the console shell), and `tests/docs/page-csp-transcripts.test.ts`
holds every recorded line in all three guides to what `pageHeaders` sends.

Every page document in the three guides now shows the shared shell (the
Instrument stylesheet, the mark and one `<main>`), and every page response
carries `x-content-type-options: nosniff`. That was applied to the recorded
documents by wrapping each in the shell, and to each `content-length` by the
shell's 490 extra bytes, which a live response confirmed (the unknown-client
error page, 704 bytes, on the project `odudu-p4g-12`); those guides were not
replayed end to end. The test above holds the headers of every recorded block,
`nosniff` included. Every page response also carries `content-language`, the
negotiated page language (`en` in every recorded block, since only `en` is
shipped); it was added to the recorded blocks by hand, after `nosniff` where
`pageHeaders` places it, and a live login-page response on the project
`odudu-p4g-13b` confirmed its value and position.

The me API's page, `the-me-api.md`, was captured on 2026-11-11 on a freshly built compose project, `odudu-p4f-i15b` (port `3000`,
`ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch commit `9b43ed8e6` with nothing uncommitted), started from an
empty volume. The stack was driven once, in the order the page shows: `seed admin`, a token for it got as in Getting the token,
then the page's blocks as one replay, each block a file run in the same shell and its output written to the page as it came back
(carriage returns and trailing spaces removed), so every id, time and request id on the page is that run's. The only block run
again alone is the one that names a subject in a query and a path: it was run once more after the first pass, on a new sign-in,
because an `echo` was added after its first command so its refusal does not run into the next output, and no other block depends on it. The earlier build of the same
stack, from `019dd64be`, refused every token a real sign-in issues, because the door wanted the me URL as the only audience; the page is
from the build that fixed it. `a refusal for a token holding me:write alone` is not on the page, because no sign-in can produce one;
the integration test of the door runs it. The stack and its image were removed afterwards.

The preflight block of `the-me-api.md` lists `POST` among the allowed methods since the delegation routes were added; it was run again on 2026-11-25 and the output is the page's, byte for byte (the last section below). `apps/server/tests/me-edges.int.test.ts` pins the value.

The me API's changes page, `the-me-api-changes.md`, and the pages the writes made stale were captured on 2026-11-11 on one freshly
built compose project, `odudu-p4f-i25` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit
`e34a77bd9` with nothing uncommitted. The changes page ran on that stack with one file added, shown on the page, that gives the
server a relay (`mailpit`, port `8092`) and turns its own outbox sender off, so `odudu send-mail` is what sends and reports; the
stack had served the other pages first, and the page's tenant `me-edit` is made by the page, its mail catcher emptied before it
began. Its blocks are one script run in one shell, each block's output written to the page as it came back (carriage returns and
trailing spaces removed), after a first pass that found and corrected the mailed link's trailing carriage return and added the
agent section; the page is from the last full pass, which includes the two 35-second waits that age a sign-in past the 30-second
window and the hundred sign-ins that fill the session limit. The administrator's token was got again when it had run for
150 seconds, as the page's own sign-ins were: that is the only thing the script does that a reader does not see. A removal refused
`last_sign_in_method` is not on the page, because a passkey is registered by a browser; `apps/server/tests/me-credential-removal.int.test.ts`
runs it. The agent section's token came from the same exchange as [Path D](../reference/transcripts/request-paths/path-d-token-exchange.md), with `lin` as the actor.

On the same stack and day, `the-me-api.md` was replayed whole (the only difference from its earlier capture is the `400` of
`profile?subject=`, which was a `200` before the profile refused a query member), the three blocks of
`get-settings-and-patch-settings.md` that show the settings were replayed with the rest of that page (the tenant document gained
`session_freshness_seconds`, so each is 32 bytes longer and the list of names the unknown-setting refusal prints has one more), the
first export block of `get-export.md` was run on a tenant `export-demo` made as the page makes it (10,629 to 10,661 bytes), and
`GET /admin/openapi.json` was fetched again (807,100 to 807,428 bytes). The stack and its image were removed afterwards. The block of `the-me-api-changes.md` that uses a token whose session ended was run once more, after every change began to need a live session, on a stack built from `84e1fb63c` (project `odudu-p4f-i25`, the same mail file), by replaying the page as far as that block; the block's output is that run's and the blocks around it are the earlier pass's.

The action page, `sending-a-person-to-change-a-credential.md`, and the pages the `allowed_actions` setting and its refusal made stale were captured on 2026-11-11 on a compose project, `odudu-p4f-i33` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `c4d445f4a` with only documentation files uncommitted. Each page ran on a database emptied before it (`down -v`, `up` on the same image, `odudu seed admin`, a token as in Getting the token), with one script that ran the page's blocks in one shell, each block as a file with no terminal input, and wrote each block's output into the page as it came back (carriage returns and trailing spaces removed). The administrator's token was got again when it was over 100 seconds old. The action page is one pass, with one 35-second wait that ages a sign-in past a 30-second window, and the `totp.ts` import path is the checkout's absolute path in the run. Pages replayed whole: `get-clients-post-clients-and-get-clientsid.md` (without its three blocks on a stack with the `mcp` policy, which keep their earlier capture), `patch-clientsid.md`, `post-clientsidsecret.md`, `delete-scopesidclientsclientid.md` and `get-adminopenapijson.md` (the size, 810,507 bytes, was the same as the number written there by hand). Blocks run alone: the client list of `getting-the-token.md`, the tenant setup and first export of `get-export.md`, the `audit-demo` and `resource-audit` sections of `get-audit.md` (the other sections keep their capture), the two new blocks at the end of the scope page and the registration refusal of `allowed_actions` in `bootstrap.md`. The run found that the first refusal said to assign `me:read` when the caller was removing it; it was corrected and the stack built again before any block was captured. Not shown: the browser ceremony that enrols a passkey, and the unavailable page for a person with no password. The stack and its image were removed afterwards. The action page and the last section of `patch-clientsid.md` were then run again whole, each on an emptied database, on a stack of the same project name built from `22971e9e4` (the password block of the action page gained a read of the password's `created_at` before and after the change, and the patch section a request without `If-Match` for a client that lacks `me:read`); those two pages are from that run, and the stack and its image were removed afterwards.

The pages for a link an administrator mails to a client's application, `post-subjectsidactions-email.md`, `post-subjectsidpassword-reset-and-post-subjectsidverification.md` and the size on `get-adminopenapijson.md`, were captured on 2026-11-11 on a compose project, `odudu-p4f-i41` (port `3141`, `ODUDU_REAP_ENABLED=false`, `ODUDU_OUTBOX_ENABLED=false`, throttles at `10000`, `ODUDU_ALLOW_PRIVATE_SMTP_HOSTS=true`), built from the branch commit `5a216493d` with only documentation files uncommitted, on a database that began empty: `seed admin`, a token as in Getting the token, then the tenants, clients, relay and subjects the pages name, made through the admin API. Each block was run as a file with no terminal input, and its output is pasted as it came back (carriage returns removed). The actions page is one pass, and its mail and Mailpit blocks keep their earlier capture, as the page says. The reset and verification page ran its three sends and two links once on a subject `grace` and once, after the reset link's password was refused as one `grace` had used a minute before, on a new subject `heidi`; the page is from the `heidi` run. The OpenAPI size was fetched from the same stack. The stack and its image were removed afterwards.

The action page, `sending-a-person-to-change-a-credential.md`, was replayed whole on 2026-11-12 on a compose project, `odudu-p4f-i51` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `06b5c1934` with only documentation files uncommitted, on a database that began empty: `seed admin`, then the page's blocks as one script in one shell, each block's output written to the page as it came back (carriage returns and trailing spaces removed). Every command in a block that names an administrator's token ran with a token got again just before it. The recovery-code section is new: it shows the refusal of a replacement inside the hour, then moves the recorded time of the set an hour and a half back with one `update` in `psql`, since the run does not wait an hour, and shows the confirmation, the revoke by an administrator through `DELETE .../recovery-codes?require_new_set=false` and the confirmation for a first set. The audit block lists `recovery_codes.refused`, which it did not before, and it was run once more alone for that filter. The guide copies the blocks it shows, and the prose of `recovery-codes.md` that said a reload issues a different ten was rewritten to point at this run; that page's own blocks were not replayed. The stack and its image were removed afterwards.

The notice mail for a change a person makes to their own sign-in was run on 2026-11-12 on a compose project, `odudu-p4f-i6` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, the mail relay of `the-me-api-changes.md` added), built from the branch commit `dabf6f5ec` with only documentation files uncommitted (`the-me-api-changes.md` was then replayed whole again on the same project name, built from `b4e06e3fc` with the same note, for the reworded advice line, and that page is from the second run), on a database that began empty: `seed admin`, a token as in Getting the token, then the page's blocks as one script in one shell, each block's output written to the page as it came back (carriage returns and trailing spaces removed), the administrator's token got again when it was over 100 seconds old. `the-me-api-changes.md` was replayed whole, with a new section, `The address being left`, and a verified address for `lin`, so the notices are in the mail catcher; the session counts after the new section are one higher than before, since it signs `grace` in once more. `sending-a-person-to-change-a-credential.md` was replayed whole on the same build, on a database emptied first (`down -v`, `up`, `seed admin`); its only change is `detail.notice` on the three `recovery_codes.issued` rows. The prose of `two-factor-authentication-with-totp.md`, `enrolling-a-passkey.md` and `recovery-codes.md` gained a sentence about the notice, and those pages' blocks were not replayed. The stack and its image were removed afterwards.

The blocks that show the tenant settings and the credential list after `recovery_code_warn_below` and `recovery_codes_low` joined were run on 2026-11-12 on a compose project, `odudu-p4f-i52` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `372c5f73c` with only documentation files uncommitted, on a database that began empty: `seed admin`, a token as in Getting the token. The first three blocks of `get-settings-and-patch-settings.md` and the first export block of `get-export.md` (made as that page makes it) were run again (the tenant document gained the setting, so each is 29 bytes longer, 10,732 for the export), and `GET /admin/openapi.json` was fetched again (814,249 to 814,529 bytes). On `the-me-api.md` the tenant, client and person were made as that page makes them and the credentials block was run again; the new block after it writes two `recovery-code` rows with `psql` for the person, since the page does not run the ceremony that makes a set, moves the threshold with the admin API and deletes the rows. The rest of those pages keep their earlier capture. The stack and its image were removed afterwards.

The pages of the three required actions were run again on 2026-11-12 on a compose project, `odudu-p4f-i12` (port `3000`, Postgres on `5412`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, the mail relay of `the-me-api-changes.md` added), built from the branch commit `95cd5ecfe` with only documentation files uncommitted, on a database that began empty, by one script in one shell that wrote each block's output as it came back (carriage returns and trailing spaces removed); the earlier run's capture is replaced. `more-required-actions.md` is that run whole, now with the required profile fields, every refusal at once, and the terms page changed under an open form. `get-subjectsidterms-acceptances.md` is new from the same run. The same script ran the first three blocks and the refusal of the names in `get-settings-and-patch-settings.md` and its Terms section, the tenant setup and first export block of `get-export.md` (11,059 bytes), `GET /admin/openapi.json` (then 825,349 bytes, 110 paths) and the two blocks of the allowed-actions section of `patch-clientsid.md`, whose refusal now names six actions. The two admin blocks repeated in `get-subjectsidrequired-actions-and-put-subjectsidrequired-actions.md` are that run's. The stack and its image were removed afterwards.

`GET /admin/openapi.json` was fetched again on 2026-11-13 on a compose project, `odudu-p4f-i12` (port `3000`, Postgres on `5412`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit that words `no-editable-profile-fields` for a required field a person may not edit, on a database that began empty; it is 825,420 bytes, 110 paths. The route needs no token. The stack and its image were removed afterwards.

An administrator's change of an email address, and a reset link that goes only to a verified address, were run on 2026-11-18 on a compose project, `odudu-adm-email` (port `3000`, Postgres on `5493`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `d7861fad6` with only documentation files uncommitted, on a database that began empty: `seed admin`, the first sign-in's password change and a token as in Getting the token, then each page's blocks as files run in one shell, each output written to the page as it came back (carriage returns and trailing spaces removed; a block that prints two responses has a blank line between them). The stack had no mail relay for the first half of the run: `get-adminopenapijson.md` (113 paths, 879,493 bytes in the header and in `wc -c`, which a hand edit had made disagree), the first block of `get-subjectsid.md` and of `patch-subjectsid.md`, the refusal for no relay in the new section of the latter, and the new section of `password-reset.md` ran there, in a tenant `reset-proof` made for it with reset and `verify_email` on, so the mail of a request is the row `email_outbox` holds for that tenant. The same stack was then brought up again with a Mailpit container on port `8092`, over the same volume, with the file the new section of `patch-subjectsid.md` shows. On that stack ran the rest of `patch-subjectsid.md` (the rename section on a tenant made again after the first had been deleted, since a request that names an email now needs a relay to reach its username conflict; the section on a pending change in a tenant `confirm-demo`, with Mailpit emptied before it began, a wait of twenty seconds for the mailed links and the trail read from the first request on), the disable of `vera` in `the-shape-of-it.md`, the console `PATCH` page and the guide that quotes it (`hopper`, disabled in place of an address change, since a pending address leaves the `ETag` as it was), and the two console refresh pages, which waited for a console session of `ada` in the `system` tenant to be within 30 seconds of expiry (6 s) and then 25 s, as those pages say. The stack and its image were removed afterwards. No other block of those pages was run again, and the other pages that read a subject were not touched since `pending_email` is in no list.

The pages of 2026-11-18 above were run again later that day on a freshly built compose project of the same name, `odudu-adm-email` (port `3000`, Postgres on `5493`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `cd012c879` with only documentation files uncommitted, after the OpenAPI text of `PATCH /subjects/:id` changed (`get-adminopenapijson.md`: 113 paths, 880,211 bytes), the audit detail of a withdrawn or removed email gained `email_change`, and a completed reset began to queue a notice. The first half ran with no mail relay, the second with the Mailpit file `patch-subjectsid.md` shows over the same volume. `patch-subjectsid.md` was replayed whole, with the removal of an address by `null` added. In `password-reset.md` the sections that end in a completed reset were replayed: `reset-audit` (including its five-minute wait for the first link to expire), `reset-breach`, after the page's breach file was loaded with `odudu breached-passwords load` as that file's page shows, and the new section on the notice. The `reset-audit` audit row says `passed` where it said `dataset_empty` before, because the dataset was loaded on this stack before that row was written. The other pages of the earlier paragraph were not run again, since nothing they show changed. The stack and its image were removed afterwards.

The three required actions that ask more of a person, `verify-email`, `update-profile` and `accept-terms`, were run on 2026-11-12 on a compose project, `odudu-p4f-i12` (port `3000`, Postgres on `5412`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, the mail relay of `the-me-api-changes.md` added), built from the branch commit `481f40e1a` with only documentation files uncommitted, on a database that began empty: `seed admin`, the first sign-in's password change, a token as in Getting the token, then one script that ran the blocks in one shell and wrote each block's output as it came back (carriage returns and trailing spaces removed). `more-required-actions.md` is that run's tenant `more-demo` whole; its two admin blocks are repeated in `get-subjectsidrequired-actions-and-put-subjectsidrequired-actions.md`. The same script then ran the first three blocks of `get-settings-and-patch-settings.md` and the refusal that lists the names, its new last section, the tenant setup and first export block of `get-export.md` (10,967 to 11,004 bytes) and `GET /admin/openapi.json` (817,876 to 823,833 bytes); every id and time on those blocks is that run's. The administrator's token was got again before each part. `no-editable-profile-fields` is not shown because no tenant lets a person edit nothing, so the refusal cannot be produced; its unit test is `packages/protocol-admin/src/service/required-action-refusal.test.ts`. The stack and its image were removed afterwards.

The blocks that show the tenant settings after the authenticator policy joined them were run on 2026-11-12 on a compose project, `odudu-p4f-i7a` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `bd0032a75` with only documentation files uncommitted, on a database that began empty: `seed admin`, a token as in Getting the token, then one script that wrote each block's output as it came back (carriage returns and trailing spaces removed). The first three blocks of `get-settings-and-patch-settings.md` and its new last section, the first export block of `get-export.md` (made as that page makes it) and `GET /admin/openapi.json` (814,529 to 816,121 bytes) were run again. The new section of `two-factor-authentication-with-totp.md` ran on the same stack with a tenant `policy-demo`; its page excerpts show only the lines that matter, and its code form for `ada` waited 65 seconds after the enrolment so that a new time step began. The passkey pages are prose, since a browser makes the ceremony. The stack and its image were removed afterwards.

The blocks that show the tenant settings after the passkey switch joined them were run on 2026-11-12 on a compose project, `odudu-p4f-i7b` (port `3000`, Postgres on `5443`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `1b6bb733b` with only documentation files uncommitted, on a database that began empty: `seed admin`, a token as in Getting the token, then shell scripts that wrote each output as it came back (carriage returns and trailing spaces removed). The first three blocks of `get-settings-and-patch-settings.md`, its new passkey switch section, the first export block of `get-export.md` (made as that page makes it, 10,913 bytes) and `GET /admin/openapi.json` (816,121 to 816,440 bytes) were run again. The new section of `enrolling-a-passkey.md` ran on the same stack with a tenant `switch-demo`; its authorization codes are shown as `CODE`. The passkey ceremony itself is not run, since a browser makes it. The stack and its image were removed afterwards.

The device cookie and the `device` field of the session lists began on 2026-11-12. The section "A session's device" of
`the-me-api.md` was run that day on a compose project, `odudu-p4f-i8` (port `3081`, Postgres on `5482`, `ODUDU_REAP_ENABLED=false`,
throttles at `10000`), built from the branch commit `01b0c3c70` with nothing uncommitted, on a freshly built stack where the page's
tenant `me-doc`, its user `grace` and its client `me-app` were made as the page makes them. Each of its commands is a file run in
one shell and its output is the file the page shows, with carriage returns removed. The sign-in helper used there keeps the
cookie jar it is given and asks for `prompt=login`, as that section says. The stack and its image were removed afterwards. The
pages that show the redirect ending a sign-in, or a session list, were run again the same day on a compose project,
`odudu-p4f-i8-replay` (server on `3081`, Postgres on `5482`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch
commit `ce1b37221` with only documentation files uncommitted. The page's commands name their own ports; the stack's
`ODUDU_PUBLIC_BASE_URL` was set to that port for the run and each `curl` was sent to `3081`, so issuers and redirects print the
page's port. Each page ran its blocks in order, on a database that held none of its own tenants (the stack's volume was dropped whenever a
page needed a name or a system tenant an earlier one had made), after the setup the page describes (the `seed`
commands, a token as in Getting the token, the sign-ins that buy a code or a session), and each output is what came back with
carriage returns removed and the cuts the page already made (a session entry or code cut to its first characters, the QR image, a
long page cut to the lines the page shows). The ids, codes, secrets and keys one block hands to the next are that run's, in the
commands and in the prose that names them. What ran: all of `the-mcp-endpoint.md`; in `getting-the-token.md`, the seed to the token
exchange; in `two-factor-authentication-with-totp.md`, the enrolment to the second sign-in, and in `recovery-codes.md`, its
sign-ins and counts, on the same database; the lockout block of `brute-force-lockout.md` (125 seconds long), `password-reset.md`
from the reset request to the sign-in with the new password, all of `password-expiry-and-changing-a-password.md`, the login POST and
the remembered login of `path-a-authorization-code-with-pkce.md`, the consent decision of `rp-initiated-logout.md` with the client
registered before it, the three logins of the session cap in `the-branches.md`,
`get-subjectsidconsents-and-delete-subjectsidconsentsclientid.md` from the consent to the revoked grant, the last block of
`delete-subjectsidrecovery-codes.md` on a tenant, client and person made as that page makes them, `delete-subjectsidsessions.md`,
and `delete-sessions.md` (a tenant `sess-demo` with the four people and two clients the page names). `guides/sign-a-user-in.md`
takes its excerpt from the new Path A block. Where a page's setup is only described, the run made it as the description reads, so a
page may show a field a later build added (the `issuerTenantName` of a `whoami`, the notice a self-registered client's consent
screen carries).

Four pages kept their earlier capture because no block of theirs shows the response: `self-registration.md` filters the sign-in to
the session cookie's line, `a-themed-sign-in-and-the-brand-route.md` prints its status code, and
`following-the-logout-redirect.md` and `guides/refresh-and-end-a-session.md` show only a logout. Five still carry the note and were
not replayed: `the-tenants-own-sign-in.md`, `get-consoleauthcallback-refused.md`, `get-consoleauthcallback-restarted.md`,
`a-refresh-the-server-refuses.md` and `guides/admin-signs-in-and-changes-a-user.md`. They continue one console sign-in across
several pages (a `state` and a login cookie the page before made) or wait out a login's lifetime, so they need the console's whole
run replayed in order. The stack and its image were removed afterwards.

The first block of `get-adminopenapijson.md` was run again on 2026-11-12 on a freshly built compose project, `odudu-p4f-i9m` (port `3093`, Postgres on `5493`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the merge commit `e82a7178b` with only documentation files uncommitted, on a database that began empty and with nothing seeded, since the route needs no token. Three changes met in that build: the `device` field of the session lists made the document 519 bytes longer (816,440 to 816,959), the longer `require_passkey` field description added 133 bytes (817,092), and the two breached-password settings added 784 more, so the document is 817,876 bytes and holds 109 paths. The block's output is what came back with carriage returns removed, and the stack and its image were removed afterwards. The `ADA` assignment added to `enrolling-a-passkey.md` is the `userSubjectId` that page's seed printed; no output of that page was run again.

The discovery document and authorization server metadata began to list `me:read` and `me:write` on 2026-11-11, and every tenant now
starts with twelve scopes. On the compose project `odudu-p4f-i15` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`,
built from the branch commit `019dd64be`), a freshly built stack with `demo`, `demo-spa` and `ada` seeded as Bootstrap seeds them, the
authorization server metadata page's two header blocks, its domain block and the `404` after it were run again (the `jq` block was
compared with its page and is identical, so it was not rewritten), and so were the discovery document at the domain in the custom
domains page, the discovery document in Path A (compared member for member with the page's block, and identical), the console
discovery block of `get-consoleapitenantstenantdiscovery-get-consoleapitenantstenantjwks.md` (on this stack's port `3000`, signed in
as `ada` through the console's own login), the first export block of `get-export.md` on a tenant `export-demo` made as that page makes
it, and the 988-scope fill of the scope limit section of `get-scopes-post-scopes-get-scopesid-patch-scopesid-and-delete-scopesid.md` (the
count was 992 before the tenant began with twelve scopes; the loop was run with 988, and a 989th create answered `409`). The two console
scope screenshots and the overview's, and the records they are checked against, were regenerated with `pnpm docs:screenshots`. The
pages of `GET /scopes/builtins` and of the restore were not run again: no block on them shows a list of the built-ins, and their prose
now names all twelve. The stack was removed afterwards.

The MCP endpoint's page, `the-mcp-endpoint.md`, was captured again, end to end, on 2026-11-06 on a freshly built compose project,
`odudu-p5a-i11c` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch commit `77b0c85d4`). The
project's volume was removed and the stack started again from the same image before the one pass the page records (the tenant `demo`
seeded as the page shows, then its commands in order), so the audit rows the page lists are all the tenant had. Every output block
was written by a replay of the page's own commands in one shell, in order, not by hand: the only steps between two blocks are the
ones the page does not show, reading `CID` from the registration's answer and `CODE` from the consent's redirect. The two `GET` and
`DELETE` requests are separated by `-w '\n\n'` so their outputs do not run together. The budget section's counts are that pass's: the
first sixty requests of the minute are served, and the ones before the loop had already spent eleven. The stack was removed afterwards.

Every connection began to name its tenant on 2026-11-06 (`serverInfo`, `instructions` and the start of each tool description), and
`whoami` to answer `issuerTenantName`, so the blocks that show those were run again on a freshly built compose project, `odudu-p5a-tn`
(port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch commit `e3fc80b17` plus the change). The
stack's volume was emptied between pages, so each page's world is the one it says. `the-mcp-endpoint.md` and `odudu-mcp-over-stdio.md`
were replayed end to end, every output block written by the replay of the page's own commands in one shell, in order, so every id and
time on them is that run's. The consent page's block on the first is the page as served now, which has gained three lines since the
earlier capture. The `initialize` and `whoami` blocks of `protect-an-mcp-server.md` were run on the guide's own steps with a person
holding `view-users` alone. The `GET /whoami` block, the final probe of `getting-the-token.md` and the block of `the-shape-of-it.md`
that disables `vera` were run again on the same project as `ada-whoami` holding `tenant-admin` and as `vera` of a tenant `policy-demo`,
so their ids belong to nothing around them. `GET /admin/openapi.json` was fetched again (request id, date and size, 806,104 bytes) because
the document grew by 188 bytes. The stack and its image were removed afterwards.

The protected resource metadata page, `protected-resource-metadata.md`, and the authorization server metadata page, `authorization-server-metadata.md`, were each replayed the same way on the same project and day,
from an empty volume, with `demo`, `demo-spa` and `ada` seeded as Bootstrap seeds them and `odudu` defined as the shell function the
other pages define. Nothing but ids, request ids and dates changed from their first captures. The `odudu mcp` entry for Claude Desktop in the guides was checked on the same project: an `initialize` sent through `docker compose exec -T -e ODUDU_MCP_KEY` was answered by the stdio server with the key in the environment only.

The MCP write tools' page, `the-mcp-write-tools.md`, was captured on 2026-11-06 on a freshly built compose project,
`odudu-p5a-i9b` (port `3000`, Postgres published on `5462`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch
commit `945baca17` plus the change). It replaces a first capture on `odudu-p5a-i9a`, which showed a write token issued with no consent
page. The stack started from an empty volume and was driven once, in the order the page shows: the tenant `demo` seeded with `ada`
holding `view-users`, `manage-clients` and `manage-tenant`, a client made through the admin API, four sign-ins, the calls. The audit rows
the page lists are all the tenant had of those actions. The psql blocks are shown without the trailing spaces the tool pads a column
with, as Prettier leaves them. The scope update was the last call of the run (its JSON-RPC ids, 12 to 14, follow the read token's call, 11, and the audit listings order by row id), so its section comes after the refusals and before the audit listings, and the page's order is the run's. The stack and its image were removed afterwards.

`GET /admin/openapi.json`'s block was fetched again on 2026-11-06 on a freshly built compose project, `odudu-p5a-i9c` (port `3091`,
built from the branch commit `5b55907c4` plus the change that made a NUL in a group's, a role's or a subject's text a refused field in the
contracts), because the document grew by 226 bytes. Its request id, date and size are that fetch's; the stack and its image were
removed afterwards. It was fetched once more on the same day on the compose project `odudu-p5a-ffa` (port `3091`, built from the
branch commit `83a96ae16`), because the description of `max_clients` changed and the document grew by 122 bytes; the block's request
id, date and size are that fetch's, and the stack and its image were removed afterwards. It was fetched a third time on 2026-11-07 on the compose project `odudu-p5a-i16` (port `3000`, built from the branch commit `98448c967`), because a group name's pattern joined the create contract and the document grew by 22 bytes (806,774 in all); it was fetched a fourth time the same day, on a freshly built `odudu-p5a-i16` from the branch commit `b5f49718c`, because the descriptions of `POST /roles` and `POST /groups` now name their limits and it grew to 806,948 bytes. The page's three blocks are that run's, and the stack and its image were removed afterwards. The default group page, `put-groupsiddefault.md`, was replayed whole on that project (published on port `3082`, as the page's commands say), built from the branch commit `b5f49718c` plus the changes after it: the tenant `defaults-demo`, `ada-t8c2` holding every admin capability and a token for the administration client, the `staff` group with its `description` and its child `everyone`, the ETag of `staff`'s roles, then the page's two blocks, with the page's ids replaced by that run's. Every block and id on the page is that run's, and the stack and its image were removed afterwards.

The `mcp` policy section of `bootstrap.md` was captured again, whole, on 2026-11-06 on the compose project `odudu-p5a-ffd` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch commit `540b9809e`, a freshly built stack with nothing done to it before the section). Every block is one pass of the section's own commands in order on that stack, so the client ids in the queries are the ones the registrations returned and the port is the one the audience names. The counts block added to the counts page (`?counts_toward_max_clients=`) and the `GET /admin/openapi.json` block were run on the same stack straight after it, the second because the new parameter grew the document by 648 bytes; the stack and its image were removed afterwards.

The two MCP pages, `the-mcp-endpoint.md` and `odudu-mcp-over-stdio.md`, and the write tools' page, `the-mcp-write-tools.md`, were captured again,
each whole, on 2026-11-07 when the wording tools (`update_tenant_text_settings`, `set_message_override`, `clear_message_override`) joined the
catalogue: the endpoint page's count of write tools is now ten, the stdio page's `--allow-writes` listing is the five tools that amend
(the display name and languages included) and none of the five that create, set or clear, and the write tools' page has a section for the
wording tools and the audit rows they leave. The compose project was `odudu-p5a-i17` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at
`10000`, built from the branch commit `56075d46d` plus the documentation), started from an empty volume before each page, one page per run.
Each page's bash blocks were run in order by one script in a single shell, with only the project name and the compose file's path changed, and
every output block was written from what that run printed (standard output and error together, carriage returns and trailing spaces
removed). The only glue between two blocks, on the endpoint page, is `CID` from the registration's answer and `CODE` from the consent's
redirect, which the script read from the two responses the page shows. Every id, key, time and request id on the three pages is that run's.
The endpoint page's budget counts came out as before and its `Retry-After` was 36 seconds. The stdio page's two reads are the only calls
its audit rows hold. The write tools' page (the tenant `demo` seeded with `ada` holding `view-users`, `manage-clients` and `manage-tenant`, a
client made through the admin API, four sign-ins, the calls in the order the page shows) keeps its psql blocks without the trailing spaces the
tool pads a column with, as Prettier leaves them; its audit listings now hold the `tenant.amend_settings`, `message_override.set` and
`message_override.delete` rows and the `set_`, `clear_` and `update_tenant_text_settings` calls the new section made, all the tenant had of
those actions, and the French sign-in page it fetches shows the text the agent set. A set, clear or settings change sent past the tool, by an
agent token the endpoint did not sign, is not on these pages: `packages/protocol-admin/tests/agent-door-wording.int.test.ts` runs it against
the real door, and the stdio page shows that `odudu mcp --allow-writes` does not offer the five. No transcript shows a system-tenant agent,
for the reason the earlier capture gave. The stack was removed afterwards, and its image with it.

The two MCP pages, `the-mcp-endpoint.md` and `odudu-mcp-over-stdio.md`, and the write tools' page, `the-mcp-write-tools.md`, were captured again,
each whole, on 2026-11-07 when the theme draft tools (`update_theme_draft`, `update_client_theme_draft`) joined the catalogue: the endpoint page's
count of write tools is now twelve, the stdio page's listing is the endpoint's minus the twelve (its `--allow-writes` listing is the same five
that amend, the two theme tools being the endpoint's alone), and the write tools' page has a section for the theme drafts and the
`theme.draft_saved` rows they leave. The compose project was `odudu-p5a-i18` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built
from the branch commit `77b5c7bc6`, built after the last change to the code, with nothing uncommitted), started from an empty volume before each page, one page per run. Each page's `bash` blocks
were run in order by one script in a single shell (each block a brace group, so a function or a variable made in one is there in the next), with
only the project name and the compose file's path changed, and every output block was written from what that run printed (standard output and
error together, carriage returns and trailing spaces removed). The endpoint page's glue between two blocks, `CID` from the registration's answer and `CODE` from the consent's redirect, was read from those two responses by the script. An earlier pass over the
write tools' page showed a token holding only `mcp:read` told to name an etag by a theme tool that had read first; the tool now makes its read with
the write bearer, the image was built again and all three pages were replayed on it, and they were replayed once more on the committed head named above when the audit row of a draft save began to carry digests, so no page mixes captures. Every id, key, time and request id on
the three pages is that run's. `055acb929` (a first draft's `warning`, and the etag beside a too-large refusal) landed after that commit and was reviewed against the three pages: none of their blocks shows either, so none was captured again. The whole-branch review's code changes (an agent held to its own tenant and off built-in scopes, a fail-closed budget root, locks and limits for role and group creation) change no response that a block on these pages shows, which was read, not run again. A theme draft sent past the tool, by an agent token the endpoint did not sign, or for a built-in client, is not on
the pages: `packages/protocol-admin/tests/agent-door-theme.int.test.ts` runs it against the real door. The theme API page,
`get-theme-put-theme-and-the-theme-routes.md`, was not replayed: nothing it shows changed (the routes the tools use answer as they did), it needs `ada`'s
administration token from another page, and it uploads `logo.png` and `background.png`, which no block of the page makes. The stack was removed afterwards, and its image with it.

`GET /admin/openapi.json`'s block was fetched once more on the same stack, on 2026-11-07, because a display name is now at most 256 characters in
the create and import contracts and the tenant document and a message override's key may hold no NUL, and the document grew by 152 bytes
(807,100 in all); it was fetched again on a freshly built stack after the review of that change, and the block is that fetch's. The pages of the message
overrides and of the settings were not replayed: no block on either shows an output the change alters (the audit rows they list are a
registration policy change, whose detail is the same), and each changed one sentence about what the audit row holds.

The stdio server's page, `odudu-mcp-over-stdio.md`, was captured, and re-captured after the admin API began recording a direct agent call, on 2026-11-06 on a freshly built compose project,
`odudu-p5a-i10b` (port `3000`, Postgres published on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch
commit `2eeb90f9f` plus the change). The stack started from an empty volume and was driven once, in the order the page shows: the
tenant `demo` seeded, a key made with `odudu mcp --keygen`, a client made with `odudu seed client` and registered with `psql`, then the
commands. The key line is shortened where it is shown, since it is a private key and the one used is gone with the stack. The psql blocks
are shown without the trailing spaces the tool pads a column with, as Prettier leaves them, and the tool names are wrapped by `fold`
at 100 columns with the trailing spaces left off. The sign-in as a person is not on the page: it ends in a browser and a loopback
listener on the machine that runs the command. `apps/server/tests/mcp-stdio.int.test.ts` runs it against the real app with a scripted
browser instead. The stack and its image were removed afterwards.

Token exchange gained two per-client limits on 2026-11-05, `token_exchange_allowed_for_public` and
`token_exchange_actor_from_other_client`, and `odudu seed client` two flags for them. On a freshly built
compose project, `odudu-p5a-i5d` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the
branch commit `56c2bc43` plus the change), with `ada` and a token got as in Getting the token, Path D's `exdoc` setup was
run again as the page now shows it (the delegation succeeds with the flag, `exdoc-exchange-restricted`'s refusal and its
audit row, the public client's refusal, the admin API `PATCH` and the exchange afterwards) and so was the `disableddoc`
setup with `token_exchange_allowed_for_public` on, whose public self-exchange answered `200` as before. The blocks of
that last section that did not change were not recorded again, and the new section's ids and times are that run's. The
`GET /admin/openapi.json` page was fetched again on it (request id, date and size, 697,119 bytes). The stack was removed afterwards.

The twelve blocks of the admin paths that show a client or the export (`delete-scopesidclientsclientid`,
`get-clients-post-clients-and-get-clientsid`, `get-export`, `getting-the-token`, `patch-clientsid` and
`post-clientsidsecret`) were run again on a second freshly built compose project, `odudu-p5a-i5f` (port `3000`,
`ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch commit `cd22f623` plus the change),
with `ada` and a token got as in Getting the token. Each page's own commands ran in order on a stack holding
only the system tenant (the tenants earlier pages made were disabled and deleted between pages), and the output
of the command before each of those blocks replaced it as it came back. Each says so under the block, because
its ids, `ETag`s and times are that run's and not those of the blocks around it; the new members are `false`
in each. The rest of those pages was not replaced. The stack was removed afterwards.

The admin API's `Idempotency-Key` was added on 2026-11-05, and `odudu reap` reports `idempotency_keys` after `client_metadata_cache`. On
a freshly built compose project, `odudu-p5a-i6a` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch
commit `5703082d` plus the change), the retention page's whole walkthrough was run again from an empty volume (the demo tenant seeded
as Bootstrap seeds it, one login, one code redeemed and one refresh rotated, then its commands in order) and each `odudu reap` report on
the page is the one that run printed, the unseeded-stack and refusal outputs excepted since the key is not in them. The ids in the seed and registration
lines around those reports are those of an earlier run. With `ada` and a token got as in Getting the token, the roles page's new section
"Retrying a create with an Idempotency-Key" and the retention page's `idempotency_keys` block ran on the same stack, in a tenant `idem-demo`, and
`GET /admin/openapi.json` was fetched again (request id, date and size, fetched on the fourth stack below and once more on the stack the service-account paragraph below names). The read-a-refusal guide's step 8 excerpts the roles
section. The stack was removed afterwards. After the review, a keyed `POST /admin/tenants` (refused) and the OpenAPI fetch were run again on a second
freshly built project, `odudu-p5a-i6b`, which was removed afterwards; the roles blocks around them are the first run's. A keyed `POST …/smtp/test` (refused) and the OpenAPI fetch were run once more on a third freshly built project, `odudu-p5a-i6c`, removed afterwards. The roles page's key listing was read on the first stack, straight after the blocks above it, and now sits before the two refusals that ran on later stacks. The OpenAPI fetch was run a last time on a fourth freshly built project, `odudu-p5a-i6d` (port `3000`, built from the branch commit `a98b9573` plus the change that declares the key's refusals on the keyed operations), removed afterwards.

A client has a service account only while it holds the `client_credentials` grant, and the audit detail of a client change gained
`service_subject_id`. On a freshly built compose project, `odudu-p5a-i7a` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at
`10000`, built from the branch commit `49085853` plus the documents), with `ada` and a token got as in Getting the token, the audit page's
`audit-demo` and `resource-audit` setups and the four queries that show `client.create` rows were run again, and the `PATCH /clients/{id}` page's
section on what a client answers about its service account was run again with `billing` made first with `authorization_code` alone, followed by the
new section on a service account following the grant (`etl` and `ops`); each block shows what that run printed, and the ids and times in those blocks
are that run's, so they refer to nothing around them. The other blocks of those pages were not replaced. The stack was removed afterwards. The OpenAPI page's capture (request id, date and
size) was taken on a last freshly built project, `odudu-p5a-i7b` (port `3000`, built from the merge of the phase branch
with this one, which carries both the problem responses and the longer descriptions), and removed afterwards. The page was fetched
once more (request id, date and size, now 805,568 bytes) after the client `PATCH` description named the idle account it reuses, on the
project `odudu-p5a-i7c` (port `3197`, built from the branch commit `ad4b2d47` plus the change), removed afterwards.

The retention page's `odudu reap` reports gained the `client_metadata_cache` key on 2026-11-05, and `cimd_clients` after it later the same day. All seven were re-run on
a freshly built compose project, `odudu-p5a-i3b` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), driven
only as far as Path A plus one refresh rotation and then through the page's own commands in order; each report was captured again and the page now shows it as it
came back. The unseeded-stack and refusal outputs were not re-run, since the key is not in them.

The `mcp` value of `client_registration_policy` was added on 2026-11-05, and the page's whole section "The `mcp` policy"
(every block of it) was run again after the registration, reaping and consent changes that followed, on the compose project
`odudu-p5a-i4g` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), freshly built from the branch plus the
change, in the order the page shows, on a tenant made for it, `mcp-demo`. The retention page's section on `dynamic_clients`
ran next on the same stack, with its own tenant `dyn-demo` and every query scoped to it; the page shows its commands,
seeding included. Ids and instants are elided in the pages where they are long, and the stack was removed afterwards.
The other registration pages predate the policy and were not run again, and no sign-in was re-run for the consent change,
whose screen is unchanged.
The settings API and `seed tenant --set` took `client_registration_policy=mcp` and `cimd_enabled` on 2026-11-05, and
a settings change's audit event began to carry their values. On the compose project `odudu-p5a-i4e` (port `3000`,
`ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch commit `8df992d2` plus the change), freshly
built with `ada` and a token got as in Getting the token, the new section "Who may register clients" of the settings
page, the first block of the bootstrap page's "The `mcp` policy" (now `seed tenant --set`) and `GET /admin/openapi.json`
(only its request id, date and size, 693,853 bytes, differ) were run. Nothing else on those pages was run again; the
stack was removed afterwards.
The retention page of the request paths gained the `dynamic_clients` key of `odudu reap` the same day, and its seven earlier reports were captured again on the project `odudu-p5a-i4c` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), freshly built and driven as the page says, as far as Path A plus one refresh rotation and then through the page's own commands in order. Its `dynamic_clients` section was captured on `odudu-p5a-i4g`, as the paragraph above says.

`cimd_enabled`, the tenant setting for client ID metadata documents, was added on 2026-11-05. The
authorization server metadata page gained a section that turns it on and off, and the settings page's
`GET`, first `PATCH` and unknown-setting refusal, the first export of `get-export.md` and the OpenAPI
page were re-run on the compose project `odudu-p5a-i3b` (port `3000`, `ODUDU_REAP_ENABLED=false`,
throttles at `10000`) with an administrator token got as in Getting the token; the first two differ from
their earlier captures only by the new member (and ids, times, `ETag`s and lengths). The rest of those
pages, and the other pages that list a tenant's settings, predate the setting and were not run again.

The custom-domain work of 2026-11-04 was captured on the compose project `odudu-p4j-tx`, built from the
branch commit `cdde6fd8` plus the documentation, on port `3000` with `ODUDU_THROTTLE_LIMIT` and
`ODUDU_LOGIN_THROTTLE_LIMIT` at `10000` and the three schedules off. The domains page of the admin
paths ran in one pass on a stack with `ada`, `demo` and `other`; `GET /admin/openapi.json`'s figures
and the `odudu reap` reports of the retention page, which now carry `tenant_issuer_retirements` and
`tenant_domains` after `console_logins` as `REAP_ORDER` places them, were run on that project and
compared with what the pages said (every report was identical). The retention page's section on domains
registers a domain and switches `demo` to it, which is why two of its counts are `1`. The page
on [a tenant's own address](../reference/transcripts/request-paths/custom-domains-a-domain-host-and-the-proxys-question.md)
sends a `Host` header to the stack's port, since no DNS names the domain; the host checks are the
real ones. Seven admin-paths pages listed the built-in roles or what `tenant-admin` carries, which grew by
`view-domains` and `manage-domains`. The blocks that showed that were run again on the same project, each
in a tenant made for it as its page describes (`holders-demo`, `admins-demo` with `grace` and `hana`,
`composites-demo`, `groups-demo` with `helpdesk` and `mei2`, and `export-demo` with the setup its page
gives): the whoami of Getting the token and of `GET /whoami`, the roles page's list a user manager picks
from, the composites of `tenant-admin`, the export, the subjects page's capability filters and
the whole of the groups page from its `helpdesk` section on. Each says so under the block, and its ids
and times are that run's, not those of the blocks around it. The admin-capabilities page and the groups page (`GET /groups`)
do not involve `tenant-admin` or the new capabilities and were not touched. The rest of the
admin paths were not run again for this phase, which stays with the end-to-end re-run of all of them.
The four agent tables the pass gained (`agent_budget_windows`, `agent_approvals`, `agent_delegations` and
`agent_instances`, which runs first) first appeared in the retention page's reports as zeros written by hand; the run of
2026-11-25 below replaced them with captured output, and the numbers and the key order were the same.
`tests/docs/retention-schedule.test.ts` holds every report to `REAP_ORDER`'s keys, and
`apps/server/tests/reap.int.test.ts` runs both rules against real rows.

A page follows the colour the person chose in the console. The console writes
the cookie `odudu-theme` (`light` or `dark`; it expires it for `system`), and
every page's `<html>` names that value in `data-theme` and nothing else: with no
cookie, or one holding anything but exactly `light` or `dark`, there is no
attribute and the page follows the operating system, so the recorded documents
below are the bytes served without it. The cookie is a preference, not a secret
or an identifier; the pages are `no-store`, so no `Vary` is needed. Two cases
give no theme that a reader might expect to: the name present twice (a cookie
planted at another path or domain cannot choose), and a `Cookie` header over
8,192 characters (the cap that bounds what a public page parses). Captured
against the project `odudu-p4g-theme`, a new stack with the tenant `acme`
seeded and nothing else:

```
$ U=http://localhost:3180/tenants/acme/protocol/openid-connect/logout
$ PAD=$(printf 'x%.0s' $(seq 1 9000))
$ curl -s "$U" | grep -m1 "<html"
<html lang="en" dir="ltr">
$ curl -s -H 'Cookie: odudu-theme=dark' "$U" | grep -m1 "<html"
<html lang="en" dir="ltr" data-theme="dark">
$ curl -s -H 'Cookie: odudu-theme=LIGHT' "$U" | grep -m1 "<html"
<html lang="en" dir="ltr">
$ curl -s -H 'Cookie: odudu-theme=x"><script>' "$U" | grep -m1 "<html"
<html lang="en" dir="ltr">
$ curl -s -H 'Cookie: odudu-theme=light; odudu-theme=dark' "$U" | grep -m1 "<html"
<html lang="en" dir="ltr">
$ curl -s -H "Cookie: odudu-theme=dark; pad=$PAD" "$U" | grep -m1 "<html"
<html lang="en" dir="ltr">
$ curl -s -H "Cookie: pad=$(printf 'x%.0s' $(seq 1 3000)); odudu-theme=dark" "$U" | grep -m1 "<html"
<html lang="en" dir="ltr" data-theme="dark">
```

The text of the server's own pages now comes from a message catalogue, and a
value somebody else wrote (a client's name, an account's name, a scope label,
an error description) is wrapped in `<bdi>` after it is escaped. Three things
changed in the recorded documents as a result: those values sit inside
`<bdi>…</bdi>`, an apostrophe in a page's own text is `&#39;` (`Can&#39;t
continue`) where it was a bare `'`, and the passkey script reads its three
sentences from `data-` attributes of its form instead of holding them. The
login page with and without a refusal, the error pages (restart link, no row,
unknown client, `415`), the logout confirmation, `Can&#39;t sign out`, the
two consent screens (the second with its client registered through dynamic
registration), the account chooser and the unverified-email page were
each run again on the project `odudu-p4g-14`; every changed line and every
changed `content-length` in the recorded blocks is the byte-for-byte result of
that change, checked against those runs, and the blocks were not replayed end
to end. The two consent screens in [the admin paths](../reference/transcripts/admin-paths/index.md) were
re-run the same way on that project, and `tests/docs/page-documents-transcripts.test.ts`
now renders each recorded consent, chooser, error, logout and throttle body back
through the real renderer. Every sentence from the catalogue sits in `<bdi>` on
the error page too, not only text somebody typed, since the page cannot tell them
apart. The sign-in refusal comparison under
[A refused login says so](../reference/transcripts/request-paths/path-a-authorization-code-with-pkce.md#a-refused-login-says-so) is a fresh run.

The pages then took one card width and a visual pass, which
[docs/phases/p4g.md](https://github.com/wizzywit/odudu/blob/main/docs/phases/p4g.md#server-pages-the-visual-pass) records. In the
recorded documents that is: the shell opens with `<p class="brand">`, the mark
beside the word `odudu`; a page that knows its tenant puts its `<h1>` in
`<header class="intro">`, with the tenant in `<p class="tenant">` and, on a
sign-in form whose parked request names a client, the line
`to continue to <bdi>…</bdi>`; a refusal is `<p class="alert" role="alert">`;
the update-password violations sit in `<div class="alert" role="alert">`; and
consent's Deny, the chooser's buttons and the passkey button carry classes. That
was applied to the 53 recorded documents and their `content-length` lines by a
script over the documents as they stood, not by replaying the guides end to end.
Seven runs on the project `odudu-p4g-vis` were compared line for line with the
matching recorded document, session ids, ports, secrets and nonces masked: the
sign-in form, the refused sign-in, the TOTP enrolment, the recovery codes, the code
form with and without a refusal, and the update-password page, whose tenant name is
the only difference. The console's sign-in form names its client `Odudu
administration`, the name of the client whose `client_id` is `odudu-admin`.

The authn-flows pages read their text from a catalogue of their own too. The
two that changed in these recordings are the authenticator enrolment page and
the recovery-codes page: the key URI, the key and each recovery code are
wrapped in `<bdi dir="ltr">` so a right-to-left page does not reorder them, which
adds 42 bytes to the first and 210 to the second (`content-length` 1568 to 1778
and 1656 to 1866). The enrolment page, a wrong code, and the recovery codes
page that follows were run on the project `odudu-p4g-15` and the blocks edited
to match (the codes, secret and session id in the blocks are those of the
earlier run, not that one); the change-password pages are byte-for-byte what
they were. `tests/docs/page-documents-transcripts.test.ts` also renders each
recorded enrolment, recovery-codes and change-password body back through its
renderer, with the QR image elided as the blocks show it.

The account pages (registration, verification, reset and the required-actions
link) and the console's sign-in refusal read from catalogues as well. Their
recordings changed only where a page's own text holds an apostrophe, now
`&#39;` (`Can&#39;t create this account`, `we&#39;ve sent`, `This link
can&#39;t be used`): 11 lines. The registration pages, the reset request, form, weak-password, success and
spent-link pages and the verification pages were run again on the project
`odudu-p4g-16` against a tenant with registration, verification and reset on,
and each recorded body that run produced matches the recorded one line for
line; the not-reused reset page and the required-actions pages are what they
were and were not re-run live. The test above now renders these bodies back through their
renderers too.

Values that change on every run — authorization codes, tokens, `jti`,
session ids, timestamps — are shortened or truncated where they appear, and
that is said each time. Nothing here is reconstructed from what the code
looks like it should do.

Three conventions that keep that promise checkable. A fenced block holding a
response **carries no language tag**, because a tagged one is reformatted by
Prettier and what a reader then sees is the formatter's markup rather than
the server's — the bytes below are the bytes served, line breaks included.
Node prints two `ExperimentalWarning` lines about its Web Crypto API on
every CLI invocation; they are on `stderr` and are trimmed from every
transcript here. And a section whose output depends on the state of the
stack it ran against **says which state** — [Retention](../reference/transcripts/request-paths/retention-what-odudu-reap-removes.md),
the second [lockout](../reference/transcripts/request-paths/brute-force-lockout.md) run and
[the throttle](../reference/transcripts/request-paths/brute-force-lockout.md#the-per-origin-throttle) each do. Everything else was run in
the order it appears, front to back, against one stack started with
`ODUDU_THROTTLE_LIMIT=1000 ODUDU_LOGIN_THROTTLE_LIMIT=1000`: a scripted
walkthrough of a whole document sends more requests a minute than the budget
a person needs ([the per-origin throttle](../reference/transcripts/request-paths/brute-force-lockout.md#the-per-origin-throttle), and
[the per-username one](../reference/transcripts/request-paths/brute-force-lockout.md#the-per-username-budget-on-sign-in) for one user
signing in again and again), and every transcript past the tenth would
otherwise be a `429`.

The unverified sign-in block in Self-registration was run again when the page's
sentence was shortened. It ran on the project `odudu-p4g-31p` on port `3197`, on a
tenant made for it with `registration_allowed` and `verify_email` on, and `ada`
registered with the same password as above. Only its request id, length and date,
and that sentence, differ from the earlier capture.

The `GET /admin/openapi.json` block was run again when the subject delete's description
grew. It ran on the project `odudu-p4g-31p` on port `3197`, a freshly built stack.

It ran again when the `If-Match` rule was reworded, and a third time when it was stated on the two `PATCH` routes: on the project `odudu-p4g-consolefix`,
port `3480` in place of the `3197` the command shows, a freshly built stack.

Registration, the reset request, the reset form and the actions form then began to
come back as the same form when they refuse, and the sign-in form began to offer the
pages beside it. The blocks that show those responses were run again against a stack
of the branch, the project `odudu-p4g-31g` on port `3195` (throttles at `10000`), and
the blocks' text now names that port and the sessions and keys of those runs: in
Self-registration the refused username, the taken address, the short password with one
rule and with three, the two password-containing-the-name refusals, the duplicate
address under the audit tenant and the new section on the way
there and back; in Password reset the refused password and the unchanged-password
refusal; in A refused login says so the refused page and the diff between the two
refusals; in Two-factor authentication the replayed enrolment code, run against a
second tenant `otp2-demo` seeded like `otp-demo`; and in Recovery codes the two
refusals of a code already spent and of one nobody holds. The audit section of
Self-registration was run again whole, on the same stack, tenant `signup-audit`, so its
keys, subject ids and audit rows are that run's. The rest of each page and the keys of
the sections around those blocks stand as the earlier runs left them. The required-actions link page, the change-password page and the reset
success page are byte-for-byte what they were, and were not run again.

A mailed link then stopped carrying the request, and the sign-in page began to set a cookie
naming the request it parks. The blocks that show those were run on a stack of the branch, the
project `odudu-p4g-31m` on port `3197` (throttles at `10000`), on tenants `demo`, `register-demo`
and `back-demo` created for them: in Path A the whole response to the authorization request of
section 2 (so the page body there is also what the server serves now, where its passkey script had
changed since the earlier run), in Self-registration the part of the way there and back that reads
the mailed link, and in Password reset the new section on coming back to the application. Their
keys, sessions and times are that run's, and the rest of each page stands as the earlier runs left it.

The pages then linked the brand favicon, `favicon.svg` and `favicon.ico`, in place of the bare mark: two
`<link rel="icon">` lines in every recorded page document and 66 more bytes in each `content-length`.
That was applied to the 16 pages that show a document by a script. The rest of those transcripts' bytes
did not change and they were not replayed end to end.

The change was checked against a live stack of the branch (project `odudu-p4g-31n`, port `3181`,
commit `15c09936`), by running the console's browser specs for the server pages, the refused sign-in,
the relying-party flow, the return to the application, the restarted sign-in and the console shell
with every HTML response saved. For each page kind a transcript quotes, the real `<head>`, from
`<!doctype html>` to `</head>`, is byte for byte the recorded one: Account created, Account updated,
Allow access?, Can&#39;t sign out, Can&#39;t use this link, Change your password, Check your email,
Choose a new password, Choose an account, Create account, Enter your authentication code, Password
reset, Save your recovery codes, Sign in, Sign-in error, Sign-in failed, Signed out and Verify your
email. Five whole documents (`Can&#39;t sign out`, `Password reset`, `Signed out` and the four
`Sign-in failed` ones) are identical to a live response, so their `content-length` is the served one too.
The `Too many attempts` and `Update your account` pages were not reachable in that run and are checked
only by the test below. The recorded console shell in `GET /console/` is an older capture that never had
the icon links; this change did not touch it.

`tests/docs/page-documents-transcripts.test.ts` proves a recorded document is the shell `page()` builds
around its title and body, and that its `content-length` is the length of the bytes shown. It does not
prove the bytes were served; the live comparison above is what does.

The password pages then gained a list of what a password needs, a small script that ticks it and says a
summary in a status line, and the `id`, `minlength`, `spellcheck`, `autocapitalize`, `autocorrect` and
`aria-describedby` of the field, and a new tenant's minimum became 15 characters.
That changed 15 recorded blocks in five transcripts: Getting the token (the change-password page),
Self-registration (eight, one of them a `grep` of a page), Following a required-actions link, Password
expiry and changing a password (the page and a trimmed excerpt, now a `grep`), and Password reset. The refusal sentences read "at least 15", the
`myADApassword` examples became `myADApassword2026` so they still break only the two rules they show,
and the `GET /settings`, range and export transcripts show `password_min_length` of 15 for a new tenant,
with the `ETag` and `content-length` of a live response.

Every changed block was run again on the branch's stack (project `odudu-p4g-31o`, port `3187`, commit
`64d30b79` plus this increment's documentation) on tenants made for it: the same tenant settings, the same password, the same submission. Each
recorded block equals the live response line for line once its ids, nonces, dates and tenant names are
masked, and each header (the `content-security-policy` with its `script-src` nonce included) is the one
served. The recorded nonces, ids and times are those of the earlier runs, except the nonces of the pages
whose script was added, which come from live responses. The `ETag` of the first `GET /settings` is the live
one.

Every command in the 26 pages of this directory was then run again, in the page's own order, against the
image built from `main` at `758fdb6e`: Bootstrap, Path A, the account pages, Paths B and C, the CORS, branches, mail and documentation
pages on the compose project `odudu-p4g-rerun-request-paths` (port 3611, a fresh volume), Retention on its own
fresh stack (`odudu-p4g-rerun-ret`, 3612) and RP-initiated logout, Brute-force lockout and Path D on a third
(`odudu-p4g-rerun-lo`, 3613). Each output was compared with the block after it, ports, ids, times, nonces and
tokens masked and `content-length` not. Where a block differed it was written again from the run, and where a
command could not have printed its block as written the command was corrected; a block that shows part of a
response says so. `docs/phases/p4g.md` lists, page by page, what was identical, what changed and what was not
run again.

The 73 pages of the admin paths were run the same way, in index order on one fresh stack (compose project
`odudu-p4g-rerun-admin-a`, port 3650) built from `main` at `9b81712c`, so a tenant holds what the pages above it
left. The pages that name a tenant's state say how it was made; where a page showed a response cut by hand,
the command now cuts it or the whole response is shown, and a page that showed fewer commands than answers
now shows each one. The audit bound page ran against 12,000,000 rows inserted as the database owner.
Bootstrap's host mode (Postgres in a container, the server from the source on a high port) and no-Docker mode
(a throwaway PostgreSQL 18.6 cluster) were run for real afterwards, and the `/token`, login POST and
`/userinfo` tables in The branches were run row by row.

The authorization and token endpoints now send an `error_description`. A block that quotes one shows the
real body or query from a live capture on a stack of this branch (project `odudu-p4g-31r`, port `3197`),
with its `content-length`. The blocks were not replayed from the top, so the keys,
times, ids and ports around an updated line are the earlier runs'. The state-less redirect in the branches
and the two responses on the CORS page were run on that stack, and their commands say so.

The two lines that had been typed from the shared redirect, the `consent_required` redirect and the
`access_denied` that follows a refused consent, are captured now. `odudu seed client --consent-required`
made a client that asks, and both ran against it on the project `odudu-p4g-31k`, port `3199`, commit
`7cf7b4db` plus this increment's documentation, on a tenant `demo` with `ada` seeded. The consent screen
that precedes them was captured in the same run, and is the page the transcripts quote, apart from the
client's name and the `content-length` that follows from it.

A registration under `verify_email` then stopped creating the account until its link is confirmed, a
held address began to be answered as a free one is, the form gained a confirmation field, and a link
began to ask before it acts. Self-registration was run again whole, block by block in the page's own
order, on the project `odudu-p4g-31k` on port `3199`, commit `869edbf7` plus this increment's
documentation, on a freshly built stack with throttles at `10000`. Each command is the block's own with
the port named and the confirmation added, so every response, page, mail capture and listing is that
run's. The mail is the capture the stack's log wrote (no SMTP host is set), and each listing is scoped to
its tenant. The sign-in page and registration-link blocks of the "way there and back" section that only
read the sign-in page were not changed and not run again. The earlier run of Path A's address verification
(a sign-in's ID token before, two visits, two presses, the ID token after) stands: that flow did not
change. The retention transcript and the reap report were run again for the new
`pending_registrations` key, on a fresh stack driven as that page describes, with one more block that adds
two pending rows. The password pages' shared script is unchanged; the registration form carries a second,
short one that shows the confirmation with the password.

`prompt=create` then began to answer with the registration page, and the discovery document gained
`prompt_values_supported`. The new Self-registration section, "Starting at the registration page", ran
on the project `odudu-p4g-31l` on port `3331`, commit `0f573be5` plus this increment's code and
documentation, a freshly built stack with throttles at `10000`, on `register-demo` seeded as that page's
first block does with its three settings on, and on `closed-demo` seeded with the same client and
nothing set; its commands name the port. Path A's section 1 was run again on that stack too, and its
recorded output differs from the live one in exactly two ways: the new member, which was added, and the
host port, which the recorded block keeps at `3000`. That block is an exception to the convention above
on purpose: `tests/docs/discovery.test.ts` compares the recorded document, member for member, with the
one the server builds for `http://localhost:3000`, and a block showing `3331` in its issuer would fail
it. Every other line of that document was confirmed identical.

Logout always asks, and the transcripts that showed a `GET` with an ID token hint ending a session were run
again for it: [RP-initiated logout](../reference/transcripts/request-paths/rp-initiated-logout.md) (the opening
section, the expired-hint section, introspection and revocation, the same request over `POST`, the `client_id` that
disagrees with the hint, the front-channel frames and the matched redirect after them) and
[Following the logout redirect](../reference/transcripts/console-paths/following-the-logout-redirect.md). They ran on
the compose project `odudu-tx`, a fresh stack with `demo`, `demo-spa`, `demo-post`, `ada` and, for the console page,
`grace` seeded, published on port `3191`, built from the branch `p4b/b-logout` at `fa7f01b3` plus the working tree
that the commit after it records. The opening section ran with a local TCP forward from port `3000` to `3191`, so its
commands read against `3000` as the guide that excerpts them does; every other re-run block names `3191`. Blocks
elsewhere on those pages, such as the deliveries queue after the front-channel logout and the offline-access
section, keep the output they had: the deliveries queue was queried again on this stack and answered as recorded.

The logout form's token then began to cover its `client_id`, `post_logout_redirect_uri` and `state` (ADR 0047). The
section on [a form edited after it was issued](../reference/transcripts/request-paths/rp-initiated-logout.md#a-form-edited-after-it-was-issued)
was captured for it, the opening section's two requests and the front-channel section's confirming `POST` were run
again, and the guide [Refresh and end a session](../guides/refresh-and-end-a-session.md) now carries the opening
section's output. They ran on a second `odudu-tx` compose project on port `3191` (the first was removed), a fresh
stack with `demo`, `demo-spa`, `demo-post` and `ada` seeded and `reports-widget` added for the front-channel
request, built from the branch `p4b/b-logout` at `0d739434` plus the working tree that the commit after it
records. The opening section ran through a local TCP forward from port `3000` to `3191`, as before, which is why
its output shows the full headers of a live response. Other blocks on those pages keep the output they had.

A client then gained `skip_logout_confirmation` (ADR 0047). The new sections were captured live: [a client may skip
the page](../reference/transcripts/request-paths/rp-initiated-logout.md#a-client-may-skip-the-page) and [turning the
logout confirmation off for one client](../reference/transcripts/admin-paths/patch-clientsid.md#turning-the-logout-confirmation-off-for-one-client),
on a throwaway compose project, `odudu-skip` on port `3193` (removed afterwards). Every block that shows a client's
representation or its `ETag` was then **run again**, so none of them is edited: on a second throwaway project,
`odudu-skip2` on port `3194` with `ODUDU_THROTTLE_LIMIT=1000 ODUDU_LOGIN_THROTTLE_LIMIT=1000`, a fresh stack built from
`p4b/b-logout` at `b68568f9` plus the working tree that the commit after it records, removed when the capture
finished. The system administrator `ada` made by `seed admin` supplied `$ADMIN_TOKEN`. The state each block needs was
made by the admin API (`POST /admin/tenants`, `POST /clients`, `PUT /groups/{id}/roles`, `PUT /smtp`, the key
rotation), and the ids the blocks name are that run's: on `GET`/`POST /clients` the tenants `demo` and
`client-facts-demo`, the listing, the search and its cursor; on `PATCH /clients/{id}` the `billing` blocks of
`client-limits-demo` and `client-pages-demo`, `demo-operator`'s `ETag` chain and the disable pair in
`client-facts-demo`; the rotation of `demo-backend` on `POST /clients/{id}/secret`; the scope removal on `DELETE
/scopes/{id}/clients/{clientId}` (its second `/authorize` command names port `3194`, so the `iss` in its output
matches it, and an `echo` between the read and the second removal keeps the status line off the end of the body); the
three `client.create` listings, the signing-key and refused listings and the id lookup on `GET /audit`, in a tenant
`audit-demo` holding `demo-backend` with a `jwks`, `demo-app`, the refused `odudu-admin` and one key rotation, and a
tenant `resource-audit`; the export of `export-demo`; the `odudu-admin` read in "Getting the token"; and the three
blocks of the OpenAPI page, whose `content-length` is that build's. Where a block's command named an older
id, tenant or `ETag`, the command was rewritten to this run's, and the text around it was left. The other blocks of those
pages stand as their earlier runs left them. The two console pages, [`POST
/console/auth/logout`](../reference/transcripts/console-paths/post-consoleauthlogout.md) and [following the logout
redirect](../reference/transcripts/console-paths/following-the-logout-redirect.md), ran on the same stack with `grace`
seeded in the `system` tenant and signed in to the console, and the second now shows the console's client signed out at
once, with no confirmation page; the log filter on the first selects the request's own `reqId`, so the stack's health
probes do not appear.

The branding and mail transcripts were run again on one stack: [the theme routes](../reference/transcripts/admin-paths/get-theme-put-theme-and-the-theme-routes.md),
[the mail preview and branding](../reference/transcripts/admin-paths/get-mailpreview-and-get-mailbranding.md),
[the message overrides](../reference/transcripts/admin-paths/get-message-overrides-put-message-overrides-and-delete-message-overrides.md),
[the SMTP test](../reference/transcripts/admin-paths/get-smtp-put-smtp-delete-smtp-and-post-smtptest.md) from its client section on,
[the tenant import](../reference/transcripts/admin-paths/post-admintenant-imports.md) and
[the themed sign-in](../reference/transcripts/request-paths/a-themed-sign-in-and-the-brand-route.md). The stack was the
compose project `odudu-p4b-tx` on port `3000` (`ODUDU_THROTTLE_LIMIT` and `ODUDU_LOGIN_THROTTLE_LIMIT` at `10000`), built from
commit `966da152`, a freshly created volume with `ada` made by `seed admin`, and a Mailpit as the
deployment's own sender (`ODUDU_SMTP_HOST`, its web port on `8725`, `ODUDU_ALLOW_PRIVATE_SMTP_HOSTS=true`). Each page ran in the
order it is written, a tenant of its own made new each time, and every output in it is that run's. The 96 by 32 pixel logos, the
640 by 360 pixel background and the 540 by 540 pixel image of random colour were made for the run. The `429` in the SMTP page ran
after the container was recreated with `ODUDU_THROTTLE_LIMIT=3`, and the stack was put back to `10000` afterwards. [The OpenAPI
document](../reference/transcripts/admin-paths/get-adminopenapijson.md) is not from this stack: its block was run again
after the last route description changed, on the compose project `odudu-p4b-fixwave` on port `3000` (throttles at `10000`),
a freshly built stack at commit `4bc3ccab` on an empty volume, and printed 103 paths and 662737 bytes, the figures the test
derives; the stack was taken down afterwards. The brand guide's stylesheet response is not from
this stack: the guide's own steps were run by hand against a separate stack on port `3227`, which is why its addresses name that
port.

The command that folds accounts holding one address in different cases, `reconciling-accounts-odudu-reconcile-accounts.md`, was run
on 2026-11-12 on a compose project, `odudu-p4f-i11` (port `3000`, Postgres on `5443`, `ODUDU_REAP_ENABLED=false`,
`ODUDU_OUTBOX_ENABLED=false`, throttles at `10000`), built from the branch commit `196ecba23` with only documentation files
uncommitted, on a database that began empty. Nothing was driven before the page's own steps: no administrator was seeded and nobody
signed in, so the evidence of a sign-in (a session and audit rows) is written with `psql`, as the page says. The page's commands are
shell commands run in one shell, each output written to the page as it came back (carriage returns and trailing spaces removed);
every id on it is that run's. Earlier runs of the page, on builds before the audit trail was read for sign-ins and before the group was read a second time, were
replaced by this one; the page's outputs are all from this run. The stack and its image were removed afterwards.

The registration form's bodies in `self-registration.md` (the refused submissions: the control character, the short password with and without the digit and capital-letter rules, the two username and address cases, and the form kept beside a `return_to`) and three admin blocks were run again on 2026-11-17 on a compose project, `odudu-t6` (port `3199`, Postgres on `5499`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from a branch commit after the `registration_username` setting and the `(required)` markers joined, on a database that began empty. A script ran each block's command as the page shows it, against `register-demo` set up as the page sets it up, and the output of each is pasted as it came back (carriage returns and trailing spaces removed); the three password-policy blocks ran in the page's order, with the two rules switched on for the second and off again before the rest, as the page says. The other blocks on the page keep their earlier capture, and the form there is the default `registration_username=required`. The same stack, after `seed admin --username ada` and a token got as in Getting the token, gave the first three blocks of `get-settings-and-patch-settings.md` (the setting list gained `registration_username`), the first export block of `get-export.md`, made as that page makes it, and `GET /admin/openapi.json` (875,330 to 875,667 bytes, 113 paths). Every id, time and request id in those blocks is that run's. The stack and its image were removed afterwards.

## Admin path transcripts

The admin API: the endpoints under `/admin/tenants/{tenant}/` that let an
operator manage a tenant instead of reaching for `psql`.

Three artifacts describe this API and each has one job. The published
OpenAPI document, served unauthenticated at `/admin/openapi.json`, is the
**reference** — generated, and the place every endpoint and every field is
listed exhaustively. This document is the **narrative** — an operator's
journey through a task, in the order they would actually hit it, with the
shape of each request and, once a live stack has been brought up to capture
it against, the real response. [Getting the token](../reference/transcripts/admin-paths/getting-the-token.md) is the **entry
point** — how to get a token that can call any of this at all.

There is one list of what is missing or refused for the whole server, and it
stays in [the roadmap](../roadmap.md#later);
this document never starts a second one. An admin endpoint that does not do
yet what its name suggests says so in its own section below, and points at
that list rather than duplicating it.

Every transcript below is captured output, and follows the same discipline
as [the request paths](../reference/transcripts/request-paths/index.md): a fenced block holding a
response carries no language tag, a section whose output depends on the
state of the stack it ran against says which state, and a precondition a
refusal depends on is shown rather than asserted.

**Reproducing a run that signs in repeatedly.** Several stacks below are
described as started with `ODUDU_THROTTLE_LIMIT=1000` (or `10000`) so a
scripted run of sign-ins is not refused. Those captures pre-date the
per-username sign-in budget, which refuses a sixth submission naming one
username from one address inside a minute
([ADR 0023](https://github.com/wizzywit/odudu/blob/main/docs/adr/0023-brute-force-authority-is-split.md)); to run any of them
again, start the stack with `ODUDU_LOGIN_THROTTLE_LIMIT=1000` as well. The
transcripts themselves are unchanged.

**The stack.** One run of `infra/docker/compose.yaml`, brought up from an
empty volume, with `odudu seed admin --username ada` run against it and a
tenant named `demo` created through `POST /admin/tenants` below. The
sections are in the order they were executed, so the ids, secrets, `ETag`s
and timestamps in them are one run's real ones and refer to each other:
`demo` is `01a0d6fc-3626-7e23-94d7-3b1b666e278f`, `ada` in the `system`
tenant is subject `01a0d6fb-0918-7846-b430-0a714b8bf7bf`. Secrets shown
here are that stack's, and it was torn down with `docker compose down -v`
when the capture finished.

**The second stack.** The sections that turn on `If-Match` being
mandatory, and the tenant and SMTP sections that describe endpoints added
after the first capture, ran against a second stack brought up the same
way from an empty volume: `seed admin --username ada`, then `demo` created
through `POST /admin/tenants`, then a subject `grace`, a role
`billing-viewer`, a group `engineering` and a scope `billing` created
through the endpoints below. Its `demo` is
`01a0d7ee-b611-71a0-b223-5a57ecbe83d8` — a different run, so its ids,
`ETag`s and timestamps refer to each other and to nothing in the sections
above. Each such section says so. It was torn down the same way.

**The third stack.** "Getting the token" was captured again, after the
session cookie gained its secret (`0071_session_secret.sql`), against a
stack brought up the same way from an empty volume with only
`seed admin --username ada` run against it. Its password, ids, code and
cookie are that run's own: its `ada` is
`01a0de12-c116-70ee-9cc1-984429980dcc`, not the subject the sections after
it name. "Getting the token" has since been captured once more, on a stack of
its own, and says so.

**The fourth stack.** "Getting the token"'s final probe and `GET /whoami`
were recaptured together (the first has since been captured again with the
rest of that section), after `whoami` started answering `capabilities`
and `crossTenant`, against this branch's own already-running development
stack rather than a fresh one — it was not brought up for this capture and
was not torn down afterward. It carries a tenant also named `demo`, under
its own id, `01a0db22-1c32-7d17-b351-697d7911033c` — a different tenant
from the one the sections above and below this note refer to by that same
name. `seed admin --username ada-whoami` run against it created the
subject behind the `GET /whoami` probe, `01a0e0a7-0ead-703a-ab34-22bcf5167d46`, rather
than reusing the existing `ada` whose password from this stack's own
history is not known here; its capabilities come from holding
`tenant-admin`, which composites every capability plus `manage-tenants`
(the same account "Getting the token" describes `ada` as). The searches
under `GET /subjects` and the two refusals under `POST /subjects` were
captured against it later, as `ada-whoami`, after its `odudu` service was
rebuilt from this branch; the searches under `GET /admin/tenants` and
`GET /clients` after a further rebuild that applied `0074`; and those under
`GET /roles`, `GET /groups`, `GET /scopes` and `GET /keys` after one that
applied `0075`, against roles and groups created in `demo` for them
through the endpoints below, as each of those sections shows (the role and
group ones, and the composites and defaults after them, have since been
recaptured on the fourteenth stack, and say so). The counts
under `GET /admin/tenants/count` were captured against it after a further
rebuild, as that section says. The memberships under `GET /subjects/:id/groups` were captured
against it after one more rebuild, in a tenant of their own, as that
section says. So were the composites under `GET /roles/:id/composites` and
the defaults under `PUT /roles/:id/default`, after a further rebuild, in a
tenant `composites-demo`. `DELETE /scopes/:id/clients/:clientId` was
captured against it after one more rebuild, as a new admin subject
`ada-scope-unassign`, in a tenant `scope-unassign-demo` created for it; its
built-in admin client guard and `DELETE /scopes/:id`'s `openid` guard were
captured together after a further rebuild, as the same subject, in a
tenant `scope-guard-demo` created for them. `GET /subjects/:id/profile`
and `PATCH /subjects/:id/profile` were captured after one more rebuild, as
a new admin subject `ada-profile` in the system tenant, in a tenant
`profile-demo` created for them, on a subject `grace` created there; the
same section was recaptured after a further rebuild fixed the write-order
and locking review found in it, as the same `ada-profile`, in a fresh
tenant `profile-demo2`, on a new subject also named `grace`; the two
resubmit-the-same-number calls at the end of it were added after one more
rebuild narrowed the reset rule to a different number, against that same
`profile-demo2` tenant and subject, continuing where the recapture left
off. `GET /subjects/:id/consents` and `DELETE /subjects/:id/consents/:clientId`
were captured after a further rebuild, as a new admin subject
`ada-consents2` in the system tenant, in a tenant `consents-demo2` created
for it, on a subject `grace` seeded there with `odudu seed user` and a
confidential client `consents-demo-app2` created with `consent_required`
— recaptured entirely, under this tenant, after a further rebuild made
`DELETE` also revoke the subject's grants against the client.
`DELETE /subjects/:id/lockout`, `DELETE /subjects/:id/sessions` and
`POST /subjects/:id/password` were captured in that order after one more
rebuild, with the `odudu` service alone started with
`ODUDU_THROTTLE_LIMIT=1000` (and, to reproduce it now,
`ODUDU_LOGIN_THROTTLE_LIMIT=1000`) so a scripted run of sign-ins is not
refused by the per-origin throttle, as a new admin subject `ada-recovery` in the
system tenant, in a tenant `recovery-demo` created for them, on a subject
`hana` seeded there with `odudu seed user`, and, for the target ceiling,
subjects `mo` and `lin` seeded beside it. The service was restarted
without that override afterwards, so the stack is back to its default
throttle of ten. The `demo-fields-check` create and read under
`POST /clients` were recaptured after a further rebuild added
`builtin_admin` and `service_subject_id` to a client's representation, as
`field-facts-admin`, a new admin subject in the system tenant — the client
was deleted and recreated under the same `client_id` in `demo`, so its row
id, secret and timestamp are later than the rest of this section's.
`GET /settings` and `PATCH /settings`, and the rename under
`PATCH /subjects/:id`, were recaptured after one more rebuild that applied
`0077_username_editable.sql`, as a new admin subject `ada-rename` in the
system tenant, in tenants `settings-demo` and `rename-demo` created for
them, as each section says. `GET /export` was captured after one more
rebuild, as a new admin subject `ada-export`, in a tenant `export-demo`
created for it, as that section says; its audit-trail queries were later
recaptured, scoped by `from=$RUN_START` instead of left unscoped, as a
further admin subject `ada-export2` against that same tenant, without
rebuilding the stack. `POST /admin/tenant-imports` was captured after one
more rebuild, as a new admin subject `ada-import`, from a tenant
`import-source` created for it into a tenant `import-demo`, as that
section says; its own unscoped audit-trail query was later recaptured,
scoped by `resource_type`/`resource_id`, as a further admin subject
`ada-import2` importing into a new tenant `import-demo2` from the same
`import-source`, again without rebuilding the stack. The range refusals
under `PATCH /settings` were captured after a further rebuild, as the same
`ada-import`, in a tenant `settings-range-demo`; the rest of that section
was not re-run.

**The fifth stack.** The sections this note names were captured against a
stack of their own: compose project `odudu-task2`, published on port 3080,
built from this branch and brought up from an empty volume with
`seed admin --username ada-t2`, each section after a rebuild that added
what it describes. It was torn down with `docker compose down -v` when the
capture finished. They are "A refusal names its field", the `ETag`
sections under scope assignment and signing keys, `GET /scopes/:id/clients`,
"Filtering by capability", "The last administrator", "The authenticators a
step may name", "The owning client, by name", and the OpenAPI entry under
`PUT /scopes/:id/clients/:clientId`.

**The sixth stack.** Every transcript whose output changed once a `400`
named its field under `errors`, a create answered its `ETag`, SMTP reported
`effective`, a flow answered `available` and a role named its owning
client was captured again against one more stack (the role and group ones
since recaptured on the fourteenth, and saying so): the same compose project
`odudu-task2` on port 3080, brought up from an empty volume built from this
branch, with `seed admin --username ada` run against it and every tenant,
client, role, group, scope and subject a section names created there
through the endpoints below — each section says which. Its `demo` is
`01a0ea4c-0884-74fa-825c-05f6ef568dd0`, a different tenant from the other
stacks' `demo`s. It was torn down with `docker compose down -v` when the
capture finished. A section that says it was captured against it refers
to nothing on the stacks above.

**The seventh stack.** `GET /subjects/:id/lockout` and
`DELETE /subjects/:id/recovery-codes` were captured against a stack of
their own: compose project `odudu-t8` on port 3080, built from this branch
with both routes in it and brought up from an empty volume with
`ODUDU_THROTTLE_LIMIT=1000` (and, to reproduce it now,
`ODUDU_LOGIN_THROTTLE_LIMIT=1000`), so a scripted run of sign-ins is not
refused by the per-origin throttle, and `seed admin --username ada-t8` run against
it. Each of the two sections says what else it seeded. It was torn down
with `docker compose down -v` when the capture finished.

**The eighth stack.** `GET /subjects/username-policy`, the refusal of a
disabled subject's token under "The shape of it", and `GET /admin/openapi.json`
(recaptured since against the twelfth stack, below) were captured against one more stack of their own: compose project
`odudu-t8b` on port 3080, built from this branch and brought up from an
empty volume, with `seed admin --username ada-t8b` run against it, then a
tenant `policy-demo` made with `odudu seed tenant` and a subject `vera`
seeded there with `odudu seed user` and granted `odudu-admin:view-users`
alone. `$VERA_TOKEN` is `vera`'s own admin access token, got the way
"Getting the token" shows but at `policy-demo`. It was torn down with
`docker compose down -v` when the capture finished.

**The tenth stack.** The sections on routes added for the operator's side of a
tenant — its sessions and grants, its mail and logout deliveries, bulk and
tenant-wide writes, claim evaluation, audit reporting and tenant deletion — the
older `GET /audit` transcripts their notes say were recaptured, and in
[the request paths](../reference/transcripts/request-paths/index.md) "One sign-in's audit trail" and the
back-channel logout queue's `attempts`, ran against one more stack: compose
project `odudu-t8b2` on port 3082, its Postgres on 5464, built from this branch
at `a66cf8df` and brought up from an empty volume with
`ODUDU_OUTBOX_ENABLED=false` and `ODUDU_LOGOUT_SENDER_ENABLED=false`, so that
mail and Logout Tokens leave only when `odudu send-mail` and `odudu
send-logouts` are run by hand, `ODUDU_ALLOW_PRIVATE_SMTP_HOSTS=true` and
`ODUDU_ALLOW_PRIVATE_CLIENT_URLS=true`, so that a relay and a logout endpoint
can name the stack's own `postgres` container, where nothing listens and so
every delivery fails, and `ODUDU_THROTTLE_LIMIT=1000`. Against it: `seed admin
--username ada-t8b2` in `system`, a tenant `ops-demo` made through `POST
/admin/tenants`, subjects `grace` (with an address), `linus` (without), `mona`,
`sam` and `uma` seeded there with `odudu seed user`, `mona` granted
`odudu-admin:manage-tenant`, `sam` `odudu-admin:manage-sessions` and `uma`
`odudu-admin:manage-users`, and a confidential client `ops-app` made through
`POST /clients` with a back-channel logout URI of
`https://postgres:9/backchannel`, row id `01a0ee8a-d1a7-7c3c-a05b-903a2d8fa123`.
`grace` then signed in through `ops-app` twice — once asking for
`offline_access` — and `linus` once. `$ADMIN_TOKEN` is `ada-t8b2`'s token, got
fresh for each section the way "Getting the token" shows, and
`P=http://localhost:3082/admin/tenants/ops-demo` throughout. Each section says
what else it seeded. The two rename refusals, `GET /admin/openapi.json` (since
recaptured against the twelfth stack), `ivy`'s
read under `GET /audit` and the back-channel logout queue ran last, on the image
rebuilt at `1507a6c3`, whose only change is the wording of the
`about:blank#logout-deliveries-pending` detail. The stack was torn down with
`docker compose down -v` when the capture finished. `DELETE
/admin/tenants/{tenant}` was captured again at the close of P4d, on a stack of its own,
as its section says.

**The twelfth stack.** Every transcript whose output changed once groups and
roles carried a `description` (the role and group ones since recaptured on the
fourteenth, and saying so), groups `default_for_new_subjects`, scopes
their client default and consent fields, a tenant `audit_event_types`, a
client the fields `0084` to `0086` added and `odudu reap` its `cleared`
report, and the sections on the routes and settings those changes added,
ran against one more stack: compose project `odudu-t8c2` on port 3082, its
Postgres on 5464, built from this branch at `15cdb46a` and brought up from
an empty volume with `ODUDU_OUTBOX_ENABLED=false`, `ODUDU_REAP_ENABLED=false`
and `ODUDU_LOGOUT_SENDER_ENABLED=false`, so that mail leaves and `reap` runs
only when run by hand, `ODUDU_ALLOW_PRIVATE_SMTP_HOSTS=true`,
`ODUDU_ALLOW_PRIVATE_CLIENT_URLS=true` and `ODUDU_THROTTLE_LIMIT=1000`, with
`seed admin --username ada-t8c2` run against it. `$ADMIN_TOKEN` is
`ada-t8c2`'s, got fresh for each section the way "Getting the token" shows.
Every tenant, client, role, group, scope and subject a section names was
created there for it through the endpoints below, each section says which,
so its ids refer to nothing on the stacks above. It was torn down with
`docker compose down -v` when the capture finished. The required-actions
transcripts under `POST /subjects/:id/actions-email` and in
[the request paths](../reference/transcripts/request-paths/following-a-required-actions-link.md),
and the audit types under `GET /audit`, ran on a later stack: compose project `odudu-t8d2` on port 3086, its Postgres
on 5466, built at `6feb06b7` and brought up from an empty volume with
`ODUDU_OUTBOX_ENABLED=false`, `ODUDU_REAP_ENABLED=false` and
`ODUDU_THROTTLE_LIMIT=1000`, with `seed admin --username ada` run against it. The
tenant `required-actions-demo` and its client `actions-app` came from `odudu seed
--tenant required-actions-demo --client actions-app --redirect-uri
https://app.example/callback --user seeder`; it was torn down with `docker
compose down -v` when the capture finished.

**The fourteenth stack.** Every transcript that shows a role or a group
answer ran against one more stack, once each such answer carried `admin_reach`,
a group's own record `subtree_admin_reach` and `holds_default_group`, and each
role in a group's roles its own `admin_reach`: compose project `odudu-t10b` on
port 3082, its Postgres on 5464, built from this branch at `539ffd7a` and
brought up from an empty volume with `ODUDU_THROTTLE_LIMIT=1000`,
`ODUDU_OUTBOX_ENABLED=false`, `ODUDU_REAP_ENABLED=false` and
`ODUDU_LOGOUT_SENDER_ENABLED=false`. Against it: `seed admin --username
ada-t10b`, then a subject `ada-sys` seeded in `system` with a password and
granted `odudu-admin:tenant-admin`, whose own admin token, got the way "Getting
the token" shows, is `$ADMIN_TOKEN` throughout. Every tenant, client, role,
group and subject a section names was made there for it through the endpoints
below, `seed client` and `seed user`, and each section says which, so the ids in
them refer to nothing on the stacks above. The transcripts that show audit rows,
counts and the answers to a subject's roles carry no role or group record and
stay on the stacks they were captured against. It was torn down with
`docker compose down -v` when the capture finished.

**The fifteenth stack.** Every transcript about a client's service account reach, the exact
lookup and the 200-entry bound under `GET /clients`, `PATCH /clients/{id}`
and [the request paths](../reference/transcripts/request-paths/bootstrap.md#dynamic-client-registration) ran
against one more stack: compose project `odudu-tx` on port 3082, its Postgres
on 5464, built from this branch at `3cf8eceb` with the changes those sections
describe, from an empty volume. Against it: `seed admin --username ada`, whose
token, got the way "Getting the token" shows, is `$ADMIN_TOKEN`; a tenant
`client-reach-demo` made through `POST /admin/tenants`, `$P` being
`http://localhost:3082/admin/tenants/client-reach-demo`; and in it a
confidential client `billing` made through `POST /clients`, row id
`01a11113-6605-7a86-baa1-1f49b57fb240`, with one redirect URI. Rows a section
writes by `psql`, which no route does, say so. It was torn down with `docker
compose down -v` when the capture finished.

**The sixteenth stack.** The transcripts about the 200-scope bound under `PUT
/scopes/{id}/clients/{clientId}`, `POST`/`PATCH /scopes`, `POST /admin/tenant-imports`
and `odudu seed assign-scope` ran against one more stack: compose project
`odudu-tx` on port 3082, its Postgres on 5464, built from this branch at
`1b3ad4cd` from an empty volume, with `ODUDU_THROTTLE_LIMIT=1000`. Against it:
`seed admin --username ada4`, whose token, got the way "Getting the token" shows,
is `$ADMIN_TOKEN`; a tenant `scope-limit-docs` made through `POST /admin/tenants`,
`$P` being `http://localhost:3082/admin/tenants/scope-limit-docs` and `$A` the
same without the tenant; in it a public client `limit-app` made through `POST
/clients`, row id `$CID` (`01a11266-76cd-7f4f-81a8-3e9b76d5b1b4`); and scopes
`reports:read` (`$SID`, `01a11266-7838-7db8-9c08-e5c64a8cf4d7`) and `late` made
through `POST /scopes`. The scopes the sections add to reach the limit were
written by `psql`, which no route does, and say so. It was torn down with
`docker compose down -v` when the capture finished.

**The eighteenth stack.** The transcripts under `GET`/`PUT /scopes/:id/roles` and
`GET`/`PUT /scopes/:id/mappers`, once a scope's roles carried `admin_reach` and its
mappers `declared`, ran against one more stack: compose project `odudu-tx` on
port 3082, its Postgres on 5464, built from this branch at `95941669` from an
empty volume, with `ODUDU_THROTTLE_LIMIT=1000`. Against it: `seed admin
--username ada`, whose token, got the way "Getting the token" shows, is
`$ADMIN_TOKEN`; a tenant `scope-reach-demo` made through `POST /admin/tenants`; in
it a scope `billing`, made through `POST /scopes`, and a role `billing-viewer`,
made through `POST /roles`. It was torn down with `docker compose down -v` when
the capture finished.

**The seventeenth stack.** "Getting the token" and the three sections after it
(the admin client itself, converting a public one, rotating the console's key)
ran against one more stack: compose project `odudu-docs-12b` on port 3082, its
Postgres on 5464, built from this branch at `b4efbb72` from an empty volume,
with `ODUDU_THROTTLE_LIMIT=10000` and a console key made for it by
`infra/docker/console-key.sh`. Against it: `seed admin --username ada`, whose
token, got the way "Getting the token" shows, is `$ADMIN_TOKEN`; and a tenant
`legacy`, seeded with `ODUDU_CONSOLE=false` so that its `odudu-admin` was public.
[Console paths](../reference/transcripts/console-paths/index.md) ran on the same stack, and its seventh run says
what else it holds. It was torn down with `docker compose down -v` when the
capture finished.

**The nineteenth stack.** The five typed refusals of `PUT /flow/executions` ran
against one more stack: compose project `odudu-docs-14` on port 3082, its Postgres on
5464, built from this branch with the typed refusals from an empty volume, with
`ODUDU_THROTTLE_LIMIT=10000` and a console key made for it by
`infra/docker/console-key.sh`. Against it: `seed admin --username ada`, whose token,
got the way "Getting the token" shows, is `$ADMIN_TOKEN`, and a tenant `flow-demo` made
through `POST /admin/tenants`. It was torn down with `docker compose down -v` when the
capture finished.

**The twentieth stack.** The three typed refusals of the signing-key routes ran against
one more stack: compose project `odudu-docs-15` on port 3082, its Postgres on 5464,
built from this branch with the typed refusals and the cut client list from an empty
volume, with `ODUDU_THROTTLE_LIMIT=10000` and a console key made for it by
`infra/docker/console-key.sh`. Against it: `seed admin --username ada`, whose token,
got the way "Getting the token" shows, is `$ADMIN_TOKEN`, and a tenant `key-refusals`
made through `POST /admin/tenants`, `$P` being its `/admin/tenants/key-refusals`. It
was torn down with `docker compose down -v` when the capture finished.

**The twenty-first stack.** The blank display name under every route that writes one ran
against one more stack: compose project `odudu-docs-17` on port 3082, its Postgres on 5464, built
from this branch from an empty volume, with `ODUDU_THROTTLE_LIMIT=10000` and a console
key made for it by `infra/docker/console-key.sh`. Against it: `seed admin --username ada`,
whose token, got the way "Getting the token" shows, is `$ADMIN_TOKEN`, and a tenant
`name-demo3` and `name-demo4` made through `POST /admin/tenants`. It was torn down with
`docker compose down -v` when the capture finished.

**The twenty-second stack.** The audit row of a test send ran against one more stack:
compose project `odudu-docs-18` on port 3082, its Postgres on 5464, built from this
branch from an empty volume, with `ODUDU_THROTTLE_LIMIT=10000` and a console key made
for it by `infra/docker/console-key.sh`. Against it: `seed admin --username ada`, whose
token, got the way "Getting the token" shows, is `$ADMIN_TOKEN`, and a tenant
`smtp-audit-demo` made through `POST /admin/tenants`. It was torn down with
`docker compose down -v` when the capture finished.

**The language captures.** The registration page for names in other languages, and the pages that
show a client, a scope, a tenant's settings or an export once they carried languages (settings,
export, clients, `PATCH /clients`, scopes, built-in scopes, the scope-client delete, the secret
rotation and the audit page up to its load test), were run on one stack: compose project
`odudu-26a` on port 3000, its Postgres on 5442, built from the branch on an empty volume, with
`ODUDU_THROTTLE_LIMIT=10000` and `ODUDU_LOGIN_THROTTLE_LIMIT=10000` and a console key made
for it. `seed admin --username ada` made the administrator, whose token, got the way
"Getting the token" shows, is `$ADMIN_TOKEN`. A script ran each command and wrote the block
that followed it, so no output was typed. Each page creates the tenants it names with
commands shown on the page; between runs of a page the script deleted those tenants, so
a page is what it printed against tenants that did not yet exist. The tokens of a
tenant's own subject (`$OPERATOR_TOKEN`, `$IVY_TOKEN`) were got by the sign-in "Getting the
token" shows, which is not repeated on the page. The PNGs the pages upload are
solid-colour images made for them and were not kept.

**Pages that name more than one run.** [Getting the
token](../reference/transcripts/admin-paths/getting-the-token.md) is the run of its first
half on a stack of its own; its client listing was run again on this stack and says so.
The last section of [the audit page](../reference/transcripts/admin-paths/get-audit.md) is
a load test of twelve million rows on stacks of their own, and says so.

### Built-in scopes

[The built-in scopes page](../reference/transcripts/admin-paths/get-scopesidimpact-get-scopesbuiltins-and-post-scopesrestore-builtins.md)
was captured by a script that ran each command and wrote the command and its output
as the blocks, so no output was typed. The stack was the project `odudu-p4g-31j` on
`http://localhost:3192`, its `odudu` service built from commit `724badf2` plus the
documentation under change, on an empty volume with a console key made for it.
`seed admin` made the administrator, and the tenant `demo`, the public client `portal`
and the role `auditor` mapped to `roles` were the only other state. The OpenAPI
section of [the admin API's OpenAPI page](../reference/transcripts/admin-paths/get-adminopenapijson.md) was run again on the
same stack with nothing seeded.

### The built-in MCP client

The blocks about `odudu-mcp` on the pages for
[`GET /clients`](../reference/transcripts/admin-paths/get-clients-post-clients-and-get-clientsid.md),
[`DELETE /clients/{id}`](../reference/transcripts/admin-paths/delete-clientsid.md) and
[`GET /export`](../reference/transcripts/admin-paths/get-export.md) were run on the project
`odudu-p5a-i22` on `http://localhost:3092`, its `odudu` service built from the working tree
of the commit that added the client, on an empty volume with a console key made for it.
`seed admin --username ada` made the administrator, whose token was got as in
[Getting the token](../reference/transcripts/admin-paths/getting-the-token.md), and the tenants
`mcp-demo` and `mcp-demo-copy` were the only other state. The rest of those three pages,
and every other transcript that lists a tenant's clients or exports one, predates the client
and was not run again, except the three blocks below.

The scope list that gained `mcp:read` and `mcp:write` was re-run on the project
`odudu-p5a-i2c` on `http://localhost:3082`, built from the working tree on an empty volume
with a console key made for it, the administrator and the token made as above: the
[console's discovery block](../reference/transcripts/console-paths/get-consoleapitenantstenantdiscovery-get-consoleapitenantstenantjwks.md)
for `system`, the [discovery block at a tenant's own address](../reference/transcripts/request-paths/custom-domains-a-domain-host-and-the-proxys-question.md#discovery)
for `demo` registered at `login.acme-corp.dev` with `seed domain --assume-verified --canonical`, and the
long export in [`GET /export`](../reference/transcripts/admin-paths/get-export.md), whose tenant `export-demo` was
made with that page's setup and held nothing else.

The blocks that show a client or the tenant settings gained `agent_type` and `delegated_actors` (these were not run again on
2026-11-25: each page needs a system administrator's token, which the console's own key signs for, and its own throwaway tenant),
and the nine `agent_*` settings, and were edited rather than run: each response line has the new
fields at their default values in the order the server writes them, each `content-length` that
precedes one is raised by the added bytes, and each `etag` that is a hash of the body shown
(the settings and the client responses on `GET /clients`, `POST /clients` and the scope
unassignment) is recomputed from it. The `etag` headers of [`PATCH /clients/{id}`](../reference/transcripts/admin-paths/patch-clientsid.md), whose
bodies are not shown, were not recomputed. The creation row of the audit page has the two client fields added
with `after` at their defaults.

### A value that changes with a build is not asserted

A transcript may show a response that holds a hashed file name, a byte size, a path
count or a `content-length` that depends on the build or on the contract, because the
block is what that run printed. It may not state one in prose as a fact unless a test
derives it from the built artefact. Where a test can, it does: the OpenAPI page's path
count and byte size are compared with the document the code generates
(`tests/docs/admin-paths.test.ts`). Where it cannot without a stack, the page says
the value belongs to the build that ran and nothing depends on it, as the console
shell and the documentation route's pages do. A new page that quotes such a value
either adds the test or scopes the value in the same commit.

## Console path transcripts

The console gateway: the routes under `/console` that sign an administrator
in to a tenant, hold that administrator's tokens server-side, and forward the
console's calls to the admin API. The browser holds nothing but a session
cookie.

[Configuration](../operating/configuration.md) is the **entry point** — which
settings turn the console on. [the admin paths](../reference/transcripts/admin-paths/index.md)
is the admin API the proxy forwards to, and this document shows only enough
of it to show the forwarding. There is one list of what is missing or refused
for the whole server, in
[the roadmap](../roadmap.md#later); this
document never starts a second one.

Every transcript below is captured output, under the same discipline as
[the request paths](../reference/transcripts/request-paths/index.md): a fenced block holding a response
carries no language tag, a section whose output depends on the state of the
stack says which state, and a precondition a refusal depends on is shown
rather than asserted. `tests/docs/console-paths.test.ts` holds every
`/console/` route this document names to the routes the server serves. Every
audit row below answers `actor_name` and `actor_origin` as well, resolved when
it is read ([Admin paths](../reference/transcripts/admin-paths/get-audit.md)).

### Replayed on the final image

Every page in this directory, and [First start](../reference/transcripts/first-start.md), was run again
against the image built from `main` at `5eeac524` and compared with the recorded blocks, ids, times and
the stack's `ip` aside. Pages that differed were re-derived from the run, and the `ada` and `grace`
chains were refreshed as wholes so each reads as one run. The refresh sections were waited for in real
time, since the token lives 300 s. The stack was the compose project `odudu-p4g-rerun-console-a` on
`http://localhost:3701` (every command on a page names `3000`, `3082` or the port it was first run on;
only the port was changed), on one fresh volume, with `ODUDU_THROTTLE_LIMIT=1000
ODUDU_LOGIN_THROTTLE_LIMIT=1000`. "Behind TLS" in
[`GET /console/auth/callback`](../reference/transcripts/console-paths/get-consoleauthcallback.md#behind-tls)
ran on the same stack, recreated with `ODUDU_TLS=true` and an `https` base. The full list, with what
changed on each page, is in `docs/phases/p4g.md`.

**The stack.** The `docker-odudu-1` container of `infra/docker/compose.yaml`,
restarted on the existing database volume. For the first two runs its `odudu`
service was built at commit `5fd4b11`; for the third it was rebuilt at
`6401476`. `ODUDU_PUBLIC_BASE_URL` is `http://localhost:3000` and
`ODUDU_CONSOLE` is left at its default, `true`. `ODUDU_TLS` is off, so the
cookies are `odudu-console` and `odudu-console-login`; with `ODUDU_TLS=true` they are
`__Host-odudu-console`, `__Host-odudu-console-login` and `__Host-odudu-console-restart` and carry
`Secure` ([captured](../reference/transcripts/console-paths/get-consoleauthcallback.md#behind-tls)).
The image built at those commits shipped no console build, so
`ODUDU_CONSOLE_DIR` (`/app/console`) was absent, and the third run logged
that below. The image has carried a build since `78826ac`;
[`GET /console/`](../reference/transcripts/console-paths/get-console.md) is captured separately, against its own
throwaway stack, because this stack's image carried no console build. The server logged these warnings when it booted for the third
run. The second line is the console cookie's plain-HTTP fallback, and the
third is the missing build. The first two lines were captured again on a later stack, with `ODUDU_TLS` off, after the
console cookie began to follow `ODUDU_TLS`:

```
{"level":40,"time":1792694569189,"pid":1,"hostname":"bfa69d731ce2","msg":"authn-flows: serving session cookies without the __Host- prefix because TLS is off. This is expected for local development only — never in production."}
{"level":40,"time":1792694569189,"pid":1,"hostname":"bfa69d731ce2","msg":"console: serving the odudu-console cookie without the __Host- prefix or Secure, because ODUDU_TLS is off. This is expected for local development only."}
{"level":40,"time":1790590008445,"pid":1,"hostname":"062313e900ce","msg":"ODUDU_CONSOLE_DIR (/app/console) has no console build (ENOENT); /console/* answers 503"}
```

**The tenant.** Every cookie, code and token below belongs to a throwaway
tenant, `console-paths`, seeded for this capture and holding nothing else.
It was created with the seed CLI, which printed one JSON line per command.
Node's `ExperimentalWarning` lines on stderr are left out.

```bash
docker compose exec -T odudu node dist/main.js seed tenant --name console-paths
docker compose exec -T odudu node dist/main.js seed user --tenant console-paths \
  --username grace --password console-paths-throwaway --email grace@example.com
docker compose exec -T odudu node dist/main.js seed grant-role --tenant console-paths \
  --username grace --role odudu-admin:tenant-admin
docker compose exec -T odudu node dist/main.js seed user --tenant console-paths \
  --username hopper --password console-paths-throwaway-2 --email hopper@example.com
```

```
{"command":"tenant","created":true,"tenant":"console-paths","tenantId":"01a0e72d-5927-73c3-b14d-a5b60d1ca9ad"}
{"command":"user","tenant":"console-paths","tenantId":"01a0e72d-5927-73c3-b14d-a5b60d1ca9ad","username":"grace","userSubjectId":"01a0e72d-5ba9-78cd-b877-7ea6d4076028"}
{"command":"grant-role","tenant":"console-paths","tenantId":"01a0e72d-5927-73c3-b14d-a5b60d1ca9ad","username":"grace","role":"odudu-admin:tenant-admin"}
{"command":"user","tenant":"console-paths","tenantId":"01a0e72d-5927-73c3-b14d-a5b60d1ca9ad","username":"hopper","userSubjectId":"01a0e72d-7fc7-7950-a1e7-1d079588f8b4"}
```

`grace` is the administrator; `hopper` is there so that a list has a second
page. The sections are in the order they ran, one curl cookie jar (`jar`)
throughout, so each section's cookies are the ones the section before it set.

Two sections come from **a second run**, twenty minutes after the first, on
the same container and tenant, with a new, empty `jar` and a new sign-in: the
refused callbacks and the path that escapes `/admin/`. Each says so in its
first line.

Three sections come from **an eighth run**, on a stack of its own built from
the branch tip at the close of the console's features: the `infra/docker`
compose file as the project `odudu-docs-18a`, on `http://localhost:3185`, its
`odudu` service built from the tree the document describes, on an empty
volume, with a console key made for it by `infra/docker/console-key.sh`.
It is where the `PATCH`, the cross-site refusals and the principal refusal
ran, one after another on one session, with a throwaway tenant,
`console-paths`, holding `grace` as its administrator and `hopper` beside her.
`grace` signed in through the same four steps the first run shows, with a new,
empty `jar`. The seed printed:

```bash
docker compose -p odudu-docs-18a exec -T odudu node dist/main.js seed tenant --name console-paths
docker compose -p odudu-docs-18a exec -T odudu node dist/main.js seed user --tenant console-paths \
  --username grace --password console-paths-throwaway --email grace@example.com
docker compose -p odudu-docs-18a exec -T odudu node dist/main.js seed grant-role --tenant console-paths \
  --username grace --role odudu-admin:tenant-admin
docker compose -p odudu-docs-18a exec -T odudu node dist/main.js seed user --tenant console-paths \
  --username hopper --password console-paths-throwaway-2 --email hopper@example.com
```

```
{"command":"tenant","created":true,"tenant":"console-paths","tenantId":"01a13ff2-eddb-7d89-8555-c32d1cd8acf9"}
{"command":"user","tenant":"console-paths","tenantId":"01a13ff2-eddb-7d89-8555-c32d1cd8acf9","username":"grace","userSubjectId":"01a13ff2-eff9-746c-b8cb-e56af2072daa"}
{"command":"grant-role","tenant":"console-paths","tenantId":"01a13ff2-eddb-7d89-8555-c32d1cd8acf9","username":"grace","role":"odudu-admin:tenant-admin"}
{"command":"user","tenant":"console-paths","tenantId":"01a13ff2-eddb-7d89-8555-c32d1cd8acf9","username":"hopper","userSubjectId":"01a13ff2-f33a-79ce-a952-0aeec04a80d4"}
```

The gateway refuses a write naming no subject in `X-Odudu-Console-Subject`, so
every write in those three sections names `grace`'s, and the principal
refusal shows the refusal beside the same write forwarded.

One section comes from **a fifth run**, on a stack of its own, the project
`odudu-signin` on `http://localhost:3082` at `0824c4e7`: the restarted
callback. It says what it seeded in its first lines.

One response comes from **a sixth run**, after the pending sign-in's window
was raised: `GET /console/auth/login` says which.

**A seventh run** follows `odudu-admin` becoming a confidential client, which
is what the gateway now signs in as: a stack of its own, the project
`odudu-docs-12b` on `http://localhost:3082`, its `odudu` service built from
commit `b4efbb72` on an empty volume, with a console key made for it by
`infra/docker/console-key.sh`. `seed admin --username ada` made the `system`
tenant's administrator, who signed in to the console with a new, empty `jar`.
Every section that makes a token, refresh or revocation call ran on it, and
each says so in its first line: [the gateway is a confidential
client](../reference/transcripts/console-paths/the-gateway-is-a-confidential-client.md), the first block of the
discovery read, [a refresh](../reference/transcripts/console-paths/a-refresh.md), [a refresh that cannot take the
lock](../reference/transcripts/console-paths/a-refresh-that-cannot-take-the-lock.md), [a refresh the server
refuses](../reference/transcripts/console-paths/a-refresh-the-server-refuses.md), and the logout with the redirect it
ends on. Their audit rows answer `actor_name` and `actor_origin`.

A client that asks for more scope than the `mcp` policy lets it hold is now registered with the part it may hold, and the
registration response gained a `scope` member. The bootstrap page's section "The `mcp` policy" was run again in full for that,
on the compose project `odudu-p5a-i11b` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, built from the branch
plus the change), on a tenant made for it, `mcp-demo`, in the order the page shows; its second registration, the changed
refusal and the budget's counts are that pass's. The MCP endpoint's page was not run again: its registration asked for
`openid mcp:read`, which now comes back as a `scope` member, so the request no longer names a scope and its response is as
it was. That changed command was run on the same project on a tenant of its own, `mcp-check`, and answered the page's
response member for member, with another id, instant and tenant name. The stack was removed afterwards.

The change-password page gained the box "End my other sessions". Getting the token was replayed from its
first block to the token's decoded payload for that, on the compose project `odudu-docs-12b` on port `3082` (throttles
at `1000`, built from the branch plus the change), after `seed admin --username ada` on an empty volume, so every
id, code, cookie and time in those blocks is that one run's; the sections after them stand as the earlier runs left
them, each saying so where its port or ids differ. Password expiry, and changing a password was run again whole on
the compose project `odudu-p4f-i9` on port `3089`, tenant `expiry-demo`, with its ids, cookies and times that run's; its
last section, on ending the other sessions, was added to it in the same run. Both stacks were removed afterwards.

The breached-password check was run on 2026-11-12 on a compose project, `odudu-p4f-i92` (port `3092`, `ODUDU_REAP_ENABLED=false`,
throttles at `10000`), twice on a database that began empty: `seed admin`, a token as in Getting the token, then one script per page
that wrote each block's output as it came back (carriage returns and trailing spaces removed). The first run, built from the branch
commit `6533a26aa`, ran the first three blocks of `get-settings-and-patch-settings.md`, its new last section and the audit read
after it, the export block of `get-export.md` (10,913 to 10,967 bytes, made as that page makes it); those are from it. `GET /admin/openapi.json` is from
the later run described above. The second run, built from the commit after the fix that stopped a remote lookup
holding a database connection and made an empty dataset read `dataset_empty`, ran `password-expiry-and-changing-a-password.md`
whole (its commands naming port `3092` and the project `odudu-p4f-i92`) and its new last section, which reads the dataset's
`status`, loads a two-line file with `odudu breached-passwords load` and shows a refusal, an acceptance and a tenant with the check
off; and `password-reset.md`, whose audit section, on its own tenant `reset-audit` with its five-minute wait, ran again before any
dataset was loaded, and whose new last section ran on a tenant `reset-breach` after it. The audit section of `self-registration.md`
was not run: its row is the one written when a mailed link is used, and that row carries no `breached_check`, so its capture
stands. The remote source is not run on any page, because it would contact a host outside the stack;
`apps/server/tests/breached-range-transport.int.test.ts` runs it against a TLS server of its own and asserts what goes on the wire.
The stacks and their images were removed afterwards.

The page for asking for a new verification link, `asking-for-a-new-verification-link.md`, was run whole on 2026-11-12 on a compose
project, `odudu-p4f-i10` (port `3000`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, the mail relay of `the-me-api-changes.md`
added), built from the branch commit `67ad66976` with only documentation files uncommitted, on a database that began empty and had
served no tenant. Its commands ran in one shell, each block's output written as it came back. A link was made to expire with a
statement run as the database owner, since the tenant's lifetime is an hour or more. Two blocks of other pages ran on the same stack
afterwards, with the tenants and the people those pages make, and are the only things of those pages that were run again. The block
of `the-me-api-changes.md` that opens the mailed link for a new address and presses its button ran on a tenant `me-edit`, with its
people `grace` and `lin` and its client `me-app` made by `odudu seed` and `seed client` instead of the admin API (the audience, the
consent requirement and the two scopes are the same; the `session_freshness_seconds` of 30 was not set, and the address change
followed the sign-in by seconds); the answer of its request to change the address and the mail it sent are shown above the block on
that page as the earlier run left them, and the block's own output is this run's. The block of `self-registration.md` that shows the
page a registration link opens, from its heading to the form, ran on a tenant `register-demo` made as that page makes it, with `ada`
registered by the form, and reads the link from the relay. The two blocks of that page that open the link and press its button were
not run again: the first filters the page to the lines it names, which this change leaves as they were. The stack and its image
were removed afterwards.

The two tables of table counts in `delete-admintenantstenant.md` and the flow query in `recovery-codes.md` were captured again on
2026-11-13, when a tenant's sign-in steps moved from `authentication_executions` into the `flows` table, on a freshly built compose
project (`odudu-13a2`, port `3187`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, the logout sender off and
`ODUDU_ALLOW_PRIVATE_CLIENT_URLS=true`), built from the branch commit with nothing uncommitted. The delete page's own command sequence ran
whole, five passes of the sender a minute apart included: `seed admin` and a token as in Getting the token, `doomed` made through
`POST /admin/tenants`, a confidential client `doomed-app` with the back-channel URI the page names made through `POST /clients`, `ada`
seeded in it and signed in once, with the code redeemed; both tables are that run's output. The flow query ran against a tenant
`otp-demo` made with `odudu seed tenant` on an earlier project built from the same tree. The stacks and their images were removed afterwards.

The flow routes' page, `get-flows-post-flows-and-the-flow-routes.md`, was captured on 2026-11-13 on a freshly built compose project, `odudu-13b`
(port `3000`, Postgres on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `c89e4a85a` with only
documentation files uncommitted, on a database that began empty: `seed admin`, the administrator's first-sign-in required action deleted
with one `delete from user_required_actions` as the screenshot capture does, a token as in Getting the token, then the page's blocks as one
script in one shell, each block's output written to the page as it came back (carriage returns and trailing spaces removed). The tenants `demo`
and `other` are made with `odudu seed tenant`. `GET /admin/openapi.json` was fetched again on the same stack (825,420 to 848,131 bytes, 110 to
112 paths, the new routes), and `odudu-mcp-over-stdio.md` was replayed whole before the page's database was emptied again: its commands name the
project `odudu-13b` where they named the earlier one, its tenant, client, key and ids are that run's, and the listing is 62 tools where it was 59,
with `get_flow` and `list_flows` among them and `list_subject_terms_acceptances`, which the earlier capture predated. The tool listing of
`the-mcp-endpoint.md` is for a person who holds `manage-clients` and `view-users`, which no flow tool needs, so it was not run again. The stack
and its image were removed afterwards.

The flow page was run again whole on 2026-11-13, with `POST /flows/{id}/make-default` added, on a freshly built compose project `odudu-13b` (port `3000`, Postgres on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`) built from the branch commit `d3c3c25c9` with nothing else uncommitted, on a database that began empty and with the same sign-in and script as above. `GET /admin/openapi.json` was fetched again on it (848,131 to 856,406 bytes, 112 to 113 paths). The stdio MCP page was not run again, since no tool changed. The stack and its image were removed afterwards.

The flow page was run once more whole on 2026-11-13 when the `428` of `make-default` was worded for that route (`If-Match is required to make a flow the default`), on a freshly built compose project `odudu-13b` (port `3000`, Postgres on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`) built from the branch commit `a7bdf3285`, on a database that began empty, by the same sign-in and script. `GET /admin/openapi.json` was fetched again on it and its size and path count are unchanged. The stack and its image were removed afterwards.

The tool listing of `the-mcp-endpoint.md` was run again on 2026-11-13, because it lacked `list_subject_terms_acceptances`, which `ada`'s `view-users` shows. It ran on a compose project `odudu-13b` (port `3000`, throttles at `10000`) built from the branch commit `310c49f3e`, on a database that began empty, with the page's own seeds, client registration and sign-in as one script (the page's blocks name `CID` and `MCP` without defining them, so the page was not replayed whole). The `listing as ada sees it` block is that run's, 25 names; the rest of the page keeps its earlier capture, and its ids are that capture's.

The flow page was run again whole on 2026-11-13 when a delete began to wait on the flow's `ETag` and the page's shell variables (`STAFF`, `DEFAULT`, `PARTNERS`, `BULK`, `ETAG`) came to be set in the blocks that show them, so a fresh shell reproduces it. It ran on a compose project `odudu-13b` (port `3000`, Postgres on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`) built from the branch commit `310c49f3e` (only documentation files uncommitted), on a database that began empty, with the same sign-in and one script that runs the page's blocks in order in one shell. `GET /admin/openapi.json` was fetched again on it (856,406 to 856,572 bytes, 113 paths). The stack and its image were removed afterwards.

`GET /admin/openapi.json` was fetched again on 2026-11-13 on a freshly built compose project `odudu-13b` (port `3000`) from the branch commit `448559042` when the description of `POST /flows` was corrected (856,572 to 856,642 bytes, 113 paths). The stack and its image were removed afterwards.

The pages that show a client, and the flow page, were run again on 2026-11-13 when a client gained `flow_id`, on a freshly built compose
project `odudu-13c` (port `3000`, Postgres on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`) built from the branch commit
`f8f433eda` with only documentation files uncommitted, on a database that began empty: `seed admin`, a token as in Getting the token (the
sign-in and the console's assertion), the tenants `demo` and `other` made with `odudu seed tenant`, then each page's blocks as one script
in one shell, each block's output written to the page as it came back (carriage returns and trailing spaces removed), the variables the
prose names set after the block that makes them, and the tenants other than `system` removed between pages so each began as its author
did. Whole: `get-flows-post-flows-and-the-flow-routes.md` (with the blocks that make a flow, a client that names it, a refused flow and a
refused deletion added), `patch-clientsid.md` (with its new section on `flow_id`), `get-clients-post-clients-and-get-clientsid.md`,
`post-clientsidsecret.md` and `delete-scopesidclientsclientid.md`, and `get-adminopenapijson.md`; the flow page and the OpenAPI block were run again after the merge below.
Three blocks of `get-clients-post-clients-and-get-clientsid.md` name port `3092`, a stack of their own, and show no `flow_id`, so they were not
run again. Only the blocks that show a client were taken from `getting-the-token.md`, whose other blocks assume a stack with no administrator, and
only the three that show a `client.create` row from `get-audit.md`, whose other blocks depend on a session its own earlier sections make: the
rows now name `flow_id` with `{"after":null}`. The stack was removed afterwards.

After 13b's fix rounds were merged (a delete waits on the flow's `ETag`), the flow page and the OpenAPI block were run again on 2026-11-13 on a
freshly built compose project `odudu-13c` (port `3000`, Postgres on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`) built from the merge
commit `1bfde6fa5`, on a database that began empty, with the same sign-in and shell as above: `get-flows-post-flows-and-the-flow-routes.md` whole,
with its own variables set in its blocks and the blocks that name `flow_id` and `flow-in-use` added (the delete there sends the flow's tag), and
`GET /admin/openapi.json` (856,642 to 858,768 bytes, 113 paths). The stack and its image were removed afterwards.

The settings a step of a sign-in flow carries were run on 2026-11-13 on a freshly built compose project, `odudu-p4f-i7c` (port `3000`,
Postgres on `5407`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `ab06c1b2b` with only documentation files
uncommitted. Each page ran whole, as one file per block in one shell, on a database emptied first (`down -v`, `up`, `seed admin`, a token as in
Getting the token) and with the tenants the page names made through the admin API before it, so every id, time and request id on the page is that
run's and its `ETag` values are the server's. The administrator's token was got again whenever it was more than 60 seconds old.
`get-flowexecutions-and-put-flowexecutions.md` is that run with its new section, `Settings on a step` (tenants `demo`, `flow-demo`, `fields-demo`
and `settings-demo`; its commands name port `3000`, where an earlier capture named `3080` and `3082`), and `get-flows-post-flows-and-the-flow-routes.md`
is that run with its new `strict` flow made, refused and deleted (tenants `demo` and `other`). `GET /admin/openapi.json` was fetched again on the
second stack (858,768 to 875,330 bytes, 113 paths). The blocks of the two flow pages that were not new came back as before, except for their ids,
times and request ids. The prose of `two-factor-authentication-with-totp.md`, `enrolling-a-passkey.md` and `recovery-codes.md` gained a sentence
about the settings of a step, and those pages' blocks were not run again. The stack and its image were removed afterwards.

The whole of `delete-admintenantstenant.md` and the three blocks of `get-clients-post-clients-and-get-clientsid.md` that named port `3092` were run again on 2026-11-16 on a freshly built compose project, `odudu-p4f-i14` (port `3141`, Postgres on `5441`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`, the logout sender off and `ODUDU_ALLOW_PRIVATE_CLIENT_URLS=true`), built from the branch commit `ba0db5392` with only documentation files uncommitted. `seed admin`, a token as in Getting the token, the tenant `doomed` made through `POST /admin/tenants`, its confidential client `doomed-app` with the back-channel URI the page names, `ada` seeded in it and signed in once with the code redeemed; then the page's one block ran as written, five passes of the sender a minute apart included, with the token got again before the deletion. Both count tables came back as before (47 rows, the same counts), and its ids, times and request ids are that run's. The three client blocks ran against a tenant `mcp-demo` made for them on the same stack. The blocks that show a client in `get-clients-post-clients-and-get-clientsid.md` and show a `flow_id` keep their capture of 2026-11-13.

The two blocks of `self-registration.md` that open the registration link twice and press its button twice were run again on the same stack, `odudu-p4f-i14`, on a tenant `register-demo` made as that page makes it, with `ada` registered by the form and the link read from the output of `odudu send-mail`, since this stack has no mail relay; the blocks name port `3141` and that run's key. Their output came back as the page showed it. The page's other blocks keep their earlier capture.

The two session pages, `get-sessions-get-sessionscount-and-get-clientsidsessions.md` and `get-subjectsidsessions-and-delete-subjectsidsessionssid.md`, were run again whole on the same stack, so their blocks show `device`. The first ran against a tenant `ops-demo` with `grace` signed in three times through the public client `ops-app` (the first asking for `offline_access`), each code redeemed; the second against a tenant `demo` with `bob` signed in once through `demo-app`, the code redeemed, after the sessions of an earlier attempt were removed from the table. Both name port `3141` and that run's ids; the first block names its client's row id and runs with `$P` set to the tenant's admin address.

`the-me-api.md` was run again on 2026-11-16 on a compose project, `odudu-p4f-i14` (port `3000`, Postgres on `5441`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `8c963076b`, on a database that began empty, as one shell that ran the page's blocks in order and wrote each block's output as it came back (carriage returns and trailing spaces removed). The sign-in helper now keeps the jar it is given and asks for `prompt=login` when `PROMPT` is set, as the page says; the section on a session's device ran again on a database of its own, so its ids are not those of the blocks above it. The new section on a browser application ran after the rest on the same tenant: its client `me-spa` lists `https://spa.example`, and its last block waits 61 seconds before it counts. The stack and its image were removed afterwards.

The sections of `getting-the-token.md` after the administrator's token (the whoami block, the admin client's representation and its refused amendments, converting a public admin client, rotating the console's key and the registered URIs) were run again on 2026-11-16 on the same stack, `odudu-p4f-i14` (port `3000`), on a database that began with `seed admin` alone, by one shell that ran each block and wrote its output, split between the commands that print it. The page's blocks name that project and that port. The variables the prose names are set in the blocks that use them: `CID` and `ETAG` for the amendment, `A` and `B` for the console's key, and the query that reads the key set or the client is the last command of each block that shows its answer. The sign-in and the token before them keep their capture on port `3082`. The stack's own key is the one `$A` names, and each section ended by putting it back.

`two-factor-authentication-with-totp.md`, down to its section on a policy that changes after somebody enrolled, and the switch run of `enrolling-a-passkey.md` were run again on 2026-11-16 on the same stack, each on a database emptied first. The blocks name port `3000`, and the values one block prints that the next sends are kept in shell variables the page now shows (`AUTH`, `SECRET`, `CODE`, `AUTHCODE`; `ADA` and `ETAG`), so that a fresh shell reproduces the page; the code of the TOTP page is made by the algorithm's own implementation, with the checkout's path as the page shows it, and the refusal of the enrolment's own code, which an earlier capture took from another stack, now runs on `otp-demo` in the session of the block before it. The page for the policy section keeps its capture of 2026-11-13: its enrolments and sign-ins were driven by a script the page does not show, and the passkey ceremony of the other page needs a browser, as that page says. The stack and its image were removed afterwards.

`recovery-codes.md` ran again on the stack the TOTP page had just run on, so its first set of codes is that page's: the sign-in with a code, the refusal of the same code typed in lower case with a space, the refusal of a wrong one, the two counts of the table and the flow's steps. The blocks name port `3000` and keep the session id in `AUTH`. The section on `rc8-demo`, whose enrolment and eight earlier sign-ins were driven by a script the page does not show, keeps its capture of 2026-11-12. The TOTP page was run a second time for this, so its codes are that run's.

The console pages that carried a note that they predate the device cookie or field were run again on 2026-11-16 on the same stack, `odudu-p4f-i14` (port `3000`), each on a database emptied first, by a script that made the requests the page describes and wrote each answer into its block: `get-consoleauthlogin.md`, `the-tenants-own-sign-in.md` and the first block of `get-consoleauthcallback.md` as one sign-in of `grace` in a tenant `console-paths` (its first block now cuts the page after the password form with `sed` and a line of `…`, as the text always said); `get-consoleauthcallback-refused.md` and `get-consoleauthcallback-restarted.md`, each whole, with the sign-in whose two answers the first shows (its `login` and `authenticate`) made by the script; `a-refresh-the-server-refuses.md`, whole, as `ada` in the `system` tenant, after a wait of four and a half minutes until the console session's access token was inside its refresh window; and steps 1 to 4 of the guide `admin-signs-in-and-changes-a-user.md`, whose lines are lines of the pages it links, from a second run of the sign-in chain that also ran `get-consoleapisession.md` (the chain of the first three pages is that run's). The ports are `3000`, and the ids, cookies, codes and times are those runs'. The other pages of the console set, and steps 5 to 8 of the guide, keep their captures. The stack and its image were removed afterwards.

On 2026-11-16 again, on the same project and port after the CORS, expose-headers and first-password changes: the section on a browser application in `the-me-api.md` was run again with a request that has no usable token and a `429` that names an origin, so it shows the allowance on a refusal and the exposed headers. `two-factor-authentication-with-totp.md` and `recovery-codes.md` were run again together on one empty database, the sign-in with a recovery code using the first set the first page printed, and each page's ID token is now decoded by a command in the block that exchanges the code, in place of the hand-written payloads of earlier runs that showed other stacks' ids and times; the page for a policy that changes and the `rc8-demo` section of the second say on the page that they are earlier captures. `getting-the-token.md` says on the page that its blocks from the `whoami` request on are a second run, and no longer pairs a `system` tenant of a console-on stack with a caption about one seeded before the console. The console screens were captured again (`pnpm docs:screenshots`) with the previous address's note naming the "me" API: the records matched and the pictures differed by pixels alone, so none was kept.

The export and import of sign-in flows were run on 2026-11-17 on a freshly built compose project, `odudu-flows-tx` (port `3000`, Postgres on `5450`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `714cd31be` with nothing uncommitted, on a database that began empty: `seed admin`, a token as in Getting the token (the sign-in with its password change and the console's assertion), then one shell that made `export-demo` as `get-export.md` makes it, with two named flows, `staff` and `kiosk`, and `billing-app` pinned to `staff`, and `import-source` as `post-admintenant-imports.md` makes it, with the same two flows and pin. Run again: the first export block of `get-export.md` (11,094 to 11,364 bytes), with a new block that selects `flow_name`, `flows` and each client's `flow`; in `post-admintenant-imports.md` the import (`201`), the export of the new tenant compared with the source's (`identical`), the `tenant.import` trail row, and three new blocks, one that selects the flows of both documents, one importing a document without the new members, and one refused for a client naming a flow the document lacks. `GET /admin/openapi.json` (875,667 to 878,881 bytes, 113 paths). Not run again: every other block of both pages, which the change does not touch (the `mcp-demo` section, the subjects, trail and refusal blocks of `get-export.md`, and the secret, key, `400`, `409`, `413`, subject-limit and composite blocks of `post-admintenant-imports.md`), so their ids and times are those of their earlier runs; and the two refusals the integration tests cover and these pages do not show (a named flow that takes the default's name, and more than 19 named flows). A first run of the same script clipped the last character of any line ending in `t` (a `sed` expression the capture used read `\t` as a letter), so `Bad Request` came out as `Bad Reques`; every block above is from the second run, which writes the response with `tr -d '\r'` alone, and each block's status line and `content-length` were checked against the saved bytes. The stack and its image were removed afterwards.

`GET /admin/openapi.json` (`get-adminopenapijson.md`) was run again on 2026-11-20 on the quickstart stack (`quickstart/stack.sh up`, project `odudu-p4i-t4`, port `3218`), built from `6ec5fc41a` with nothing uncommitted, after the admin document began to share its problem responses (the size fell from 880,211 to 416,057 bytes). Every block on the page was run, and its output is pasted as it came back. The stack and its image were removed afterwards.

`GET /admin/openapi.json` was fetched again on 2026-11-20 (416,057 to 414,104 bytes: a `204` is no longer described with a JSON body), on a freshly built compose project, `odudu-p4i-t20`, built from the working tree of the branch with the change uncommitted; the stack and its image were removed afterwards.

`GET /admin/openapi.json` (`get-adminopenapijson.md`) was run again on 2026-11-21 on the quickstart stack (`quickstart/stack.sh up`, project `odudu-t29`, port `3295`), built from `a85820e9e`, the committed tree of the branch (the image was built from `git archive` of that commit, so nothing was uncommitted; the commits after it change documentation and its tests only). The size, 414,104 bytes, and the 113 paths are those of the previous run, whose build was from a working tree with the change uncommitted; the page's header block (request id and date) is from this run, and so are the first bytes and the `securitySchemes` block, which came back as written. The stack and its image were removed afterwards.

`GET /me/openapi.json` (the section "The description of the API" of `the-me-api.md`, new) was run on 2026-11-21 on the quickstart stack (`quickstart/stack.sh up`, project `odudu-t29`, port `3295`), built from `10e817234`, the committed tree of the branch (the image was built from `git archive` of that commit, so nothing was uncommitted), on a database that began empty and with nothing seeded, since the route needs no token. It showed 29,734 bytes and 7 paths, the first 150 bytes and the `securitySchemes` block as they came back; the page's other sections keep their earlier capture. The stack and its image were removed afterwards.

### The agent pages, the delegation routes and the replays of 2026-11-25

Five pages show agents, and all five were captured on 2026-11-25 on one quickstart stack with its mail catcher (`docker compose`
project `odudu-docs-p5`, `quickstart/compose.yaml` with an override file that raises `ODUDU_THROTTLE_LIMIT` and
`ODUDU_LOGIN_THROTTLE_LIMIT` to 1,000, port `3200`, `mailpit` on `8225`), built from the branch commit `ff92bff2d` with only
documentation files uncommitted, started from an empty volume and driven in this order, in one shell, each block's output written
to the page as it came back (carriage returns and trailing spaces removed): `request-paths/ciba-bc-authorize-and-the-token-poll.md`
(which makes the tenant `demo`, `ada`, `grace`, the service `agent-admin` and the agent client `my-agent`, and holds the helpers the
others use), `request-paths/the-approval-page.md`, `admin-paths/get-agents-get-agentsid-delete-agentsid-and-get-agent-approvals.md`
and `request-paths/agent-delegations-through-the-me-api.md`. Grace's address was verified through the mail the stack sent. Two
corrections came out of the run: the paging parameter of the agent lists is `cursor` (the page had called it `next`, which is the
member of the answer that carries it), and the first poll after a `slow_down` has to wait ten seconds, not five. The preflight
block of `the-me-api.md` was run in the same shell, on the same stack, against the client `my-app` that lists
`https://spa.example`; its output equals the page's, so the `POST` in `access-control-allow-methods`, which an earlier increment
had written by hand, is what the server answers.

The guide [Delegate to an agent](../guides/agent-delegation.md) was run by `tools/docs-run` against a quickstart stack, after
the quick start page, as the `docs-commands` workflow runs it; every block passed.

Replayed on the same day, on a stack of the same image started with `ODUDU_REAP_ENABLED=false` on port `3000`:

- `request-paths/retention-what-odudu-reap-removes.md`, every block except the three that show the pass's refusals
  (on a stack migrated and not yet seeded, and with the serving role's configuration removed), which keep their earlier capture:
  none of them has a key the agent tables touch. The stack was driven only as far as Path A with one refresh rotation, as the page
  says, and the tenant `idem-demo` and its two keys were made just before the block that backdates them. Every count and the
  order of the keys equal what had been written by hand; only the ids in the domain and `dyn-demo` blocks are this run's.
- `admin-paths/get-adminopenapijson.md`: the size, 431,767 bytes, and the 116 paths equal the figures that had been recomputed.
- The discovery blocks that had been edited by hand when CIBA was added, run again on that stack with the tenant `demo` and its
  canonical domain `login.acme-corp.dev`: blocks 1 and 2 of `authorization-server-metadata.md`, the discovery block of
  `path-a-authorization-code-with-pkce.md` (its block stays a `json` fence, the repository's check reads it, and prettier lays the server's one line out),
  block 8 of `custom-domains-a-domain-host-and-the-proxys-question.md` and block 1 of
  `console-paths/get-consoleapitenantstenantdiscovery-get-consoleapitenantstenantjwks.md`, run with a console session of the
  system administrator. The bodies were what the hand edits had written; the `content-length` of the last two had not been
  raised, and is now the real one.
- The last section of `request-paths/the-me-api.md`, the description of the API: it had not been run since the delegation routes
  were added and showed seven paths and 29,734 bytes; the document now has nine paths and is 34,428 bytes long, and the page says so.

`request-paths/the-approval-page.md` was run again the same day, after its markup and `content-length` had been edited by hand for
the request's lines in the reader's language: on a freshly built quickstart stack with its mail catcher (project `odudu-docs-p5`,
port `3200`, throttles at 1,000, built from the branch commit `0446e3980`'s tree by `git archive`, started from an empty volume) driven
only through the setup blocks of the CIBA page before it, so the tenant `demo`, `ada`, `grace`, `agent-admin` and `my-agent` are that
page's and none of its requests exist. Every block's output replaced the page's; apart from ids, times, the form token and the
`Date` header, it equals what had been written, `content-length: 1584` included. The stack and its image were removed afterwards.

Not shown by any of these: a person with no session sent through the console's sign-in and back to the approval page at a tenant's
own domain, the ten-minute expiry of an approval by waiting, and a request refused for a person who already holds 20 waiting
approvals; `packages/protocol-oidc/tests/ciba.int.test.ts`, `approval-page.int.test.ts` and `apps/server/tests/me-delegations.int.test.ts`
run them. The stack and its image were removed afterwards.

`GET /assistant/status` was run on 2026-11-25 on a compose project, `odudu-p5c-i2` (port `3112`, Postgres on `5512`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `42d6edcf8` with only documentation files uncommitted, on a database that began empty: a tenant `assist-demo` and two `client_credentials` clients made with `odudu seed`, one block per request as the page shows. The stack was started again over the same volume with a compose override that sets the assistant variables for the second run. `GET /admin/openapi.json` (117 paths, 434,046 bytes) was fetched from it, and one `whoami` block was added to `get-whoami.md`. The three blocks that printed `tenant-admin`'s nine composites or a subject's nine admin capabilities, in `get-export.md`, `get-rolesidcomposites-and-delete-rolesidcompositeschildid.md` and `get-subjects.md`, were run again on 2026-11-25 on a second compose project, `odudu-p5c-i2b` (port `3000`, Postgres on `5512`, throttles at `10000`), built from the branch commit `42b3f43b1`, on a database that began empty: `seed admin --username ada`, a token as in Getting the token, then each page's tenant made through the admin API (`holders-demo` as the page says but without `seed`), and each block's output written to its page as it came back. The pages `getting-the-token.md`, `post-clientsidsecret.md`, `get-roles-post-roles-get-rolesid-patch-rolesid-and-delete-rolesid.md` and `get-subjectsidgroups-and-put-subjectsidgroups.md` print capability lists and keep their earlier capture, which each says. The Roles and neighbouring console pictures were taken on 2026-11-25 with `with-stack.sh` (project `odudu-p5c-i2-shots`) and the Playwright 1.65.1 Chromium of the machine cache; only the four screens whose records changed keep their new pictures. Both stacks and their images were removed afterwards.

`GET /assistant/settings` and `PUT /assistant/settings` were run on 2026-11-26 on a compose project, `odudu-p5c-i8` (port `3118`, Postgres on `5518`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `a7ac35c16` with the console and documentation changes of the increment uncommitted, on a database that began empty: a tenant `assist-demo` and four `client_credentials` clients made with `odudu seed`, one script that ran every block in the order the page shows them and wrote its output as it came back. The first run used `infra/docker/compose.assistant.yaml` over `compose.yaml` to set the assistant variables; the stack was then started again over the same volume with `compose.yaml` alone for the last three blocks. `GET /admin/openapi.json` (122 paths, 449,100 bytes) was fetched again on 2026-11-26 on a stack of its own, `odudu-p5c-i8b` (port `3000`), built from the merge of this branch with the phase branch. The prose of `get-assistantstatus.md` was changed to point at the new page; its blocks were not run again, and a tenant with no settings row answers as they show.

The assistant's conversation routes (`post-assistantconversations-and-the-conversation-routes.md`) were run on 2026-11-26 on a compose project, `odudu-p5c-i5` (port `3115`, Postgres on `5515`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from the branch commit `c83531cf0` with the increment's files uncommitted, on a database that began empty: a tenant `assist-demo` and three `client_credentials` clients made with `odudu seed`, one block per request as the page shows. The server was started with a compose override that sets `ODUDU_ASSISTANT_MODELS` to `standard=openai-compatible:demo-model` and the base URL to a local script on the host that answers every chat completion with one sentence in three pieces, 150 ms apart, so the model's words are the script's and the server's are real. `GET /admin/openapi.json` (121 paths, 444,308 bytes) was fetched after the image was rebuilt from the final tree. The page was run again on 2026-11-26, as the next paragraph says, because the conversation's identity changed after this run. The stack and its image were removed afterwards.

The assistant's conversation routes (`post-assistantconversations-and-the-conversation-routes.md`) were run again on 2026-11-26, after a conversation began to act under a grant of the built-in `odudu-assistant` client derived from the administrator's console sign-in, from the branch commit `b16fe4e25` with the increment's files uncommitted. This run was not a compose project: Postgres 17 ran in a container named `odudu-p5c-i5b-pg` (host port `5515`, the compose file's `initdb` role script), and the server ran from the branch's sources with `node src/main.ts` on port `3115` with `ODUDU_CONSOLE=false`, `ODUDU_REAP_ENABLED=false`, throttles at `10000` and `ODUDU_ASSISTANT_MODELS=standard=openai-compatible:demo-model`, pointed at a local script that stands in for the model, on a database that began empty: a tenant `assist-demo` made with `odudu seed`, three administrators who each signed in through the loopback authorization code flow of `getting-the-token.md` (a console sign-in puts the same grant behind a token), and one `client_credentials` client. Every block on the page was written from that run's output, the tool call and its audit rows included. The container and the processes were removed afterwards.

`GET /whoami` gained `assistant_available` and was run on 2026-11-26 on a compose project, `odudu-p5c-i8c` (port `3000`), built from the branch commit `394dfc92f` with the change uncommitted, on a database that began empty: tenants `demo` and `assist-demo`, a `client_credentials` client holding `use-assistant`, one script writing the output as it came back; the stack was started again over the same volume with `infra/docker/compose.assistant.yaml` for the `true` block. The cross-tenant block of `get-whoami.md`, and the whoami bodies in `getting-the-token.md`, `delete-sessions.md`, `get-audit.md`, `get-export.md`, `get-mail.md`, `get-roles-post-roles-get-rolesid-patch-rolesid-and-delete-rolesid.md` and `get-subjectsidgroups-and-put-subjectsidgroups.md`, show the answer before `assistant_available` was added and were not run again. `GET /admin/openapi.json` (122 paths, 449,100 bytes) was fetched again from the same build.

The assistant's changes page, `post-assistantconversationsidapprovals-and-the-act-routes.md`, was captured on
2026-11-26 on a freshly built compose project, `odudu-i9` (port `3115`, `ODUDU_REAP_ENABLED=false`, throttles at `1000`), built from the
branch commit `7b164736b` with nothing uncommitted and started from an empty volume. The model was a script outside the repository, an
OpenAI-compatible endpoint on the host (`ODUDU_ASSISTANT_MODELS=standard=openai-compatible:demo-model`), that reads the role a message
names and proposes changing its description. The page's blocks are one script run once: `seed admin`, the loopback sign-in of
[Getting the token](../reference/transcripts/admin-paths/getting-the-token.md) for `ada`, then each block's output written as it came back. The
first pass found a mistake in the script's reading of the `etag` and was run again from the start on the same image; the page is from
the second. The refusal of the assistant's own token and of another administrator is not on the page, because no sign-in can produce
either; `apps/server/tests/assistant-approvals.int.test.ts` runs them.

The section "A system administrator in another tenant" of `post-assistantconversations-and-the-conversation-routes.md` was run on
2026-11-26 from the branch commit `45ae27fe5` with the page and the other documentation changes of the increment uncommitted. It was
not a compose project: Postgres 17 ran in a container named `odudu-p5c-i5c-pg` (host port `5517`, the compose file's `initdb` role
script) and the server ran from the branch's sources with `node src/main.ts` on port `3117` with `ODUDU_CONSOLE=true`,
`ODUDU_REAP_ENABLED=false`, throttles at `10000` and `ODUDU_ASSISTANT_MODELS=standard=openai-compatible:demo-model`, pointed at a local
script on the host that asks for `count_subjects` when a message says "how many". The database began empty: `odudu seed admin
--username ada`, her loopback sign-in as in [Getting the token](../reference/transcripts/admin-paths/getting-the-token.md), the tenants
`acme` and `globex` and one `client_credentials` client with `odudu seed`, and five people through the admin API as `ada`. One script ran
every block in the order the section shows them and wrote each output as it came back. The first pass, with `ODUDU_CONSOLE=false`, could
not sign `ada` in, because the console assertion needs the console's key, so its blocks answered 401 and it was discarded. The container and the
processes were removed afterwards. The rest of the page keeps its earlier capture.

The OpenAPI page's block was captured again on the same day on a fresh build of the same project, from the working tree of the commit after `7b164736b` that changed the card's wording (the image labels itself `bbca6958f`, the commit before it): 126 paths and 458408 bytes.

`GET /admin/openapi.json` was fetched again on 2026-11-27 on a compose project, `odudu-e2e` (port `3080`, throttles at `10000`), built from the branch commit that lets a system administrator Act in another tenant, on a database that began empty; it is 497,402 bytes, 134 paths, after the descriptions of the conversation and mode routes gained a sentence. The route needs no token. The stack and its image were removed afterwards.

The assistant's changes page, `post-assistantconversationsidapprovals-and-the-act-routes.md`, and the OpenAPI block of
`get-adminopenapijson.md` were captured again on 2026-11-27 from the working tree of the branch `p5c-w0`, on 134 paths and 498903 bytes.
It was not a compose project: Postgres 17 ran in a container (`odudu-w0-pg`, host port `5531`, the compose file's `initdb` role script) and
the server ran from the sources with `node apps/server/src/main.ts` on port `3115` with `ODUDU_REAP_ENABLED=false`, throttles at `1000` and
`ODUDU_ASSISTANT_MODELS=standard=openai-compatible:demo-model`, pointed at a script on the host that reads the role a message names,
proposes changing its description and says what the tool returned. `ada` and her token were got as in
[Getting the token](../reference/transcripts/admin-paths/getting-the-token.md). The blocks ran in the order the page shows them, in one
script, each output written as it came back (carriage returns and trailing spaces removed); the two `psql` blocks ran in that container,
and the second conversation's message and its approval, which the page does not show, were made between the mode switch and the
decision. The container and the processes were removed afterwards.

The two MCP tool listings were captured again on 2026-12-02 from the working tree of the branch `p5c-r1a` (the commit `d94c12e47` plus
documentation), when three read tools were added: `list_registration_tokens`, `list_subject_credentials` and `get_smtp_status`. The
stack was a compose project, `odudu-13b` (port `3000`, Postgres on `5463`, `ODUDU_REAP_ENABLED=false`, throttles at `10000`), built from
that tree on a database that began empty. One script ran the seeds, the client registration and the sign-in of
[The MCP endpoint](../reference/transcripts/request-paths/the-mcp-endpoint.md) as `ada`, and then the service account, its key and the
handshake of [odudu mcp over stdio](../reference/transcripts/request-paths/odudu-mcp-over-stdio.md), in that order. Two blocks are that
run's: the `listing as ada sees it` block, now 27 names where it was 25, and the stdio listing, now 65 tools where it was 62. The rest of
each page keeps its earlier capture, and the ids and times in it are that capture's. The stack and its image were removed afterwards.
