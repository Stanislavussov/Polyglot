# The extension has its own token on its own routes

**Decision:** `/api/ext/` accepts only a revocable bearer token and answers any origin. The session
cookie does not work there, and the token works nowhere else.

**Why:** an extension's origin differs per browser and install, and asking for access to our site
would show every learner a permission warning. A lost token can only translate and save.

**Based on:** no cookie is accepted under the prefix, so open CORS gives a foreign page nothing (verified by
`apps/web-api/src/extension.integration.test.ts`).

**Rejected:** sharing the website's session cookie (opens the whole account);
`identity.launchWebAuthFlow` (assumed unavailable in Safari); a code typed by hand (phishing).

**Breaks if:** a route under `/api/ext/` ever starts to accept the cookie.
