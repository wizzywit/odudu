# Changelog

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this package adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Three read tools in the catalogue: `list_registration_tokens`, `list_subject_credentials` and `get_smtp_status`. Each answers less than its admin route does: no registration token, no credential id, and no relay login or password flag. The admin API now admits the three routes to an agent's token; a server older than that refuses them, and each tool then answers an error.

## [0.1.1] - 2026-11-23

### Changed

- No code change. The first version published from the release workflow, which checks that releases from CI reach npm.

## [0.1.0] - 2026-11-23

### Added

- `odudu-mcp`, the command, installable with `npx @odudu-io/mcp-stdio --base-url … --tenant …` on a machine with neither the Odudu image nor a checkout. It takes the options of `odudu mcp`, signs a person in through the browser or a service account through a private key, and writes only the protocol to standard output. `--help` prints the options.
- A failure line and the commands a message tells you to type (`--logout`, `--keygen`) name the command you ran: `odudu-mcp` here, `odudu mcp` from the server's command line.
