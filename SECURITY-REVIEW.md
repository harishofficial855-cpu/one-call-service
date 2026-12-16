# Security Review Summary

Review date: 2026-12-15

> Historical review: dependency and deployment observations below describe the
> repository state on the review date and must be revalidated against the
> current branch before being treated as current.

## Critical finding

**MongoDB Node.js driver SRV validation can redirect database traffic outside the expected domain.**

- Advisory: [GHSA-qmhq-mh7j-xr7c](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c), also identified as CVE-2026-126837.
- Dependency evidence at review time: [backend/package-lock.json](./backend/package-lock.json) resolved Mongoose 7.8.14 to MongoDB driver 5.9.2. The affected driver range was `>=3.3.3 <7.8.0`; patched driver versions began at 7.8.0.
- Mongoose 7.8.17 still pinned MongoDB driver 5.9.2, so no Mongoose 7 patch fully resolved this SRV advisory. Mongoose 9.13.6 used the patched driver, but upgrading to that major version was not authorized at that time and was not performed during that review.
- A non-SRV Atlas connection string could avoid the SRV lookup path, but no connection-string change was made. Any such change must use an Atlas-generated seed list and be verified for TLS, replica-set, authentication, and application compatibility before production use.

## Dependency audit at review time

- Root and frontend production dependency audits: **0 vulnerabilities** after compatible lockfile updates.
- Backend production dependency audit: **2 critical audit entries**, representing the vulnerable MongoDB driver dependency and its Mongoose dependency path. The backend driver was affected in the reviewed snapshot.
- No automatic major upgrades or production configuration changes were made.

## Configuration and repository checks at review time

- `frontend/.env` was staged for deletion; the local file remained present and ignored. Its tracked variable names were frontend `VITE_*` settings. No values are reproduced in this report.
- The staged snapshot contained no real `.env` additions or modifications. `.gitignore` protected `.env`, `.env.*`, and `node_modules/`, while allowing `.env.example`.
- A credential scan found no known MongoDB URI-with-credentials, AWS access-key, or private-key pattern in staged additions/modifications. Credential-like matches were limited to test/documentation fixtures; values were not printed.
- The staged `backend/node_modules` deletions were dependency cleanup only; the local directory remained present and ignored.
- The workspace had no linked Vercel project, so production environment variables and deployment settings could not be verified. Vercel must provide `VITE_API_URL` as a production build variable; its value must not be committed.

## Validation at review time

- Backend tests: **48 passed, 0 failed**.
- Root production build: **passed**; generated eight service-area pages and `sitemap.xml`.
- The generated sitemap had no service-detail URLs because the live service catalog returned no services in the earlier read-only production check.
- `git diff --cached --check`: **passed**.

No production database records, environment values, deployments, or pushes were changed by that review.
