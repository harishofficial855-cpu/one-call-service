# Security Review Summary

Review date: 2026-12-15

## Critical finding

**MongoDB Node.js driver SRV validation can redirect database traffic outside the expected domain.**

- Advisory: [GHSA-qmhq-mh7j-xr7c](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c), also identified as CVE-2026-126837.
- Dependency evidence: [backend/package-lock.json](./backend/package-lock.json) resolves Mongoose 7.8.14 to MongoDB driver 5.9.2. The affected driver range is `>=3.3.3 <7.8.0`; patched driver versions begin at 7.8.0.
- Mongoose 7.8.17 still pins MongoDB driver 5.9.2, so no Mongoose 7 patch fully resolves this SRV advisory. Mongoose 9.13.6 uses the patched driver, but upgrading to that major version was not authorized and was not performed.
- A non-SRV Atlas connection string could avoid the SRV lookup path, but no connection-string change was made. Any such change must use an Atlas-generated seed list and be verified for TLS, replica-set, authentication, and application compatibility before production use.

## Dependency audit

- Root and frontend production dependency audits: **0 vulnerabilities** after compatible lockfile updates.
- Backend production dependency audit: **2 critical audit entries**, representing the vulnerable MongoDB driver dependency and its Mongoose dependency path. The current backend driver remains affected.
- No automatic major upgrades or production configuration changes were made.

## Configuration and repository checks

- `frontend/.env` is staged for deletion; the local file remains present and ignored. Its tracked variable names are frontend `VITE_*` settings. No values are reproduced in this report.
- The staged snapshot contains no real `.env` additions or modifications. `.gitignore` protects `.env`, `.env.*`, and `node_modules/`, while allowing `.env.example`.
- A credential scan found no known MongoDB URI-with-credentials, AWS access-key, or private-key pattern in staged additions/modifications. Credential-like matches were limited to test/documentation fixtures; values were not printed.
- The staged `backend/node_modules` deletions are dependency cleanup only; the local directory remains present and ignored.
- The workspace has no linked Vercel project, so production environment variables and deployment settings could not be verified. Vercel must provide `VITE_API_URL` as a production build variable; its value must not be committed.

## Validation

- Backend tests: **48 passed, 0 failed**.
- Root production build: **passed**; generated eight service-area pages and `sitemap.xml`.
- The generated sitemap has no service-detail URLs because the live service catalog returned no services in the earlier read-only production check.
- `git diff --cached --check`: **passed**.

No production database records, environment values, deployments, or pushes were changed by this review.
