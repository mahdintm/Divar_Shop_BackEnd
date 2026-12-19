# AGENTS.md — Divar Shop BackEnd

## Project context (verified from README.md and package.json)
- This repository is the Node.js / Express BackEnd for Divar Shop.
- The package is configured as an ES module project (`"type": "module"`) with `app.js` as its main entry point.
- The dependencies include Express, MySQL2, dotenv, JSON Web Token, CORS, and Active Directory integration.
- The documented environment variables include MySQL connection settings, `TOKEN_KEY`, LDAP settings, and `PORT`. Actual values must remain local and secret.
- The documented scripts are `npm run dev` (nodemon) and `npm start` (node app.js). The current package manifest does not declare a test or lint script.

## Working rules
1. Trace the relevant route, controller/handler, middleware, database, and LDAP code before making a change. Verify real file paths and call flows instead of assuming a conventional folder layout.
2. Preserve the current Express and ES module architecture. Do not convert module systems or upgrade major dependencies without explicit approval.
3. Keep SQL parameterized. Never concatenate untrusted input into SQL, LDAP filters, filesystem paths, or shell commands.
4. For authentication, preserve password/token handling, authorization checks, and error boundaries. Never log passwords, tokens, LDAP bind credentials, connection strings, or full secret-bearing environment values.
5. Validate request bodies, query parameters, route parameters, uploaded data, and external directory responses. Handle missing, malformed, and unexpected values safely.
6. Treat MySQL and LDAP/Active Directory as external services. Do not connect to, modify, or run destructive operations against production systems during development or tests.
7. Do not expose configuration values from `.env` or local secret files. Do not commit `.env`, credentials, certificates, private keys, or access tokens. Use `.env.example` only as a names-and-placeholder reference.
8. Maintain API compatibility unless the task explicitly requests a breaking change. Document any necessary FrontEnd or CDN contract changes.
9. Make the smallest coherent change; avoid unrelated refactors and dependency churn.

## Validation
- Install dependencies with `npm ci` when a compatible lockfile exists; otherwise inspect the repository state before choosing an install command.
- Documented commands: `npm run dev` and `npm start`.
- The current `package.json` does not define `test` or `lint`; do not invent or report those scripts as available.
- Use safe static checks such as `node --check` on changed JavaScript files where applicable. Integration checks require explicitly configured, non-production test services.
- Report which checks were actually run, which were unavailable, and any remaining risks.

## Git safety
- Work only on the currently checked-out task branch. Before editing, verify the branch and working tree.
- Never edit the default branch (`main`) directly. If currently on `main`, stop and ask for a task branch.
- Do not force-push, merge, deploy, or rewrite Git history.
- Local commits on the task branch may be prepared only as requested. Ask before pushing or opening a pull request unless the user has explicitly authorized that operation for the current task.
