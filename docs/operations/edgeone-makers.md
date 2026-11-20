# EdgeOne Makers deployment

## Project shape

Create a Git-integrated Makers project from `YunYouJun/studio` with these settings:

| Setting | Value |
| --- | --- |
| project name | `yunyoujun-studio` |
| production branch | `main` |
| root directory | `apps/web` |
| framework | Nuxt |
| Node.js | `24.18.0` |
| install command | `installCommand` from `apps/web/edgeone.json` |
| build command | `buildCommand` from `apps/web/edgeone.json` |

Local development and the `check` CI job use the LTS release pinned in `.nvmrc`. EdgeOne Makers pre-installs Node.js `24.18.0`, which satisfies Nuxt's runtime requirement. Keep `edgeone.json` and the `edgeone-runtime` CI job on the same EdgeOne-supported version, and list both versions in `package.json`.

The EdgeOne commands use `npm exec` to load the pnpm version pinned in the root `package.json`, since Makers' documented package-manager versions stop at pnpm 11. CI gets the same pin through `pnpm/action-setup`.

This must be a Git project. Do not create a direct-upload project and do not run `edgeone makers deploy` for routine releases. A successful push to `main` is the production deployment trigger.

## Runtime variables

Configure both Preview and Production deliberately. Production requires:

```dotenv
NUXT_PUBLIC_APP_ORIGIN=https://studio.yunyoujun.cn
NUXT_PUBLIC_CLOUDBASE_ENV_ID=<yunle.fun production env id>
NUXT_PUBLIC_DRIVE_ORIGIN=https://drive.yunle.fun
NUXT_PUBLIC_CLOUD_STACK_ORIGIN=https://cms.yunle.fun
NUXT_PUBLIC_SSO_CLIENT_ID=studio-web
NUXT_PUBLIC_SSO_EXCHANGE_URL=https://api.yunle.fun/sso-ticket
NUXT_PUBLIC_SSO_ORIGIN=https://www.yunle.fun
NUXT_PUBLIC_SSO_REDIRECT_URI=https://studio.yunyoujun.cn/
NUXT_APP_SECRET=<output of openssl rand -base64 32>
NUXT_STUDIO_ALLOWED_USER_IDS=<owner CloudBase UID>
NUXT_STUDIO_AUTOMATION_TOKEN=<separate random value with at least 32 characters>
NUXT_STUDIO_AUTOMATION_USER_ID=<same allowlisted owner CloudBase UID>
NUXT_STUDIO_CLOUDBASE_ENV_ID=yunlefun-8g7ybcxc7345c490
NUXT_STUDIO_CONTENT_BRANCH=main
NUXT_STUDIO_CONTENT_DRIVER=github
NUXT_STUDIO_CONTENT_OWNER_UID=<same allowlisted owner CloudBase UID>
NUXT_STUDIO_CONTENT_REPOSITORY=YunYouJun/studio-content
NUXT_STUDIO_DRIVE_API_BASE=https://drive.yunle.fun/api/v1
NUXT_STUDIO_DRIVE_CONSUMER_CREDENTIAL=<managed Drive BFF secret>
NUXT_STUDIO_DRIVE_SPACE_ID=spc_studio
NUXT_STUDIO_GITHUB_TOKEN=<optional server-only read-only GitHub token>
NUXT_STUDIO_GITHUB_APP_ID=<private GitHub App id>
NUXT_STUDIO_GITHUB_INSTALLATION_ID=<content repo installation id>
NUXT_STUDIO_GITHUB_PRIVATE_KEY=<server-only PEM private key>
NUXT_STUDIO_GITHUB_WEBHOOK_SECRET=<random webhook secret>
NUXT_STUDIO_X_CLIENT_ID=<server-only X OAuth 2.0 client id>
NUXT_STUDIO_X_CLIENT_SECRET=<server-only X OAuth 2.0 client secret>
NUXT_STUDIO_X_REFRESH_TOKEN=<server-only X offline.access refresh token>
NUXT_STUDIO_STORAGE_DRIVER=cloudbase
NUXT_STUDIO_SSO_CLIENT_ID=studio-web
NUXT_STUDIO_SSO_ISSUER=https://www.yunle.fun
NUXT_STUDIO_SSO_JWKS_URL=https://api.yunle.fun/sso-ticket
CLOUDBASE_APIKEY=<server-only CloudBase API key>
```

The content GitHub App is installed on exactly `studio-content` with Contents read/write and Metadata read; it does not request Administration, Workflows or repository-hook management. Use GitHub's UI to create the private repository and then select it during App installation. Never expose its key, `CLOUDBASE_APIKEY`, the planning automation token, X OAuth values or the Drive consumer credential with a `NUXT_PUBLIC_` prefix, and never copy Drive COS
credentials into this project. The consumer credential authorizes only the Studio BFF; the browser receives only one
short-lived exact-item download capability after its Studio session, same-origin checks and atomic publication approval pass. The X refresh token must include `tweet.write`, `media.write`, `users.read` and `offline.access`; rotate it by updating the server variable without writing it to CloudBase Campaign data or Git.

## Domain binding

1. Complete one successful production deployment.
2. Add `studio.yunyoujun.cn` to the production environment in Makers.
3. Read the actual ownership TXT and CNAME targets returned by Makers; never infer the target from another project.
4. Write those records in the `yunyoujun.cn` Cloudflare zone with the CNAME set to DNS only.
5. Wait for Makers ownership verification and managed TLS.
6. Verify DNS, HTTPS, redirect callback, unknown-account denial and owner login.

If DNS must be rolled back, restore the previous record before removing the Makers custom domain. At initial launch no previous `studio` record exists, so rollback means removing only the newly created records.

## Release checklist

1. Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`.
2. Confirm every control collection/index exists, the GitHub App can read/write the selected content repo, and `main` rejects force-push/deletion. The nuxt-auth-utils 0.6 session migration uses `NUXT_APP_SECRET` and requires users to sign in again after the first deployment. For cutover, complete preview/apply/smoke before running the separate draft cleanup.
3. Confirm the `edgeone-runtime` CI job builds and starts the production server on the Node.js version pinned in `edgeone.json`, then passes the authentication/BFF smoke test.
4. Commit with Conventional Commits and push `main`.
5. Confirm the Git deployment uses the expected commit SHA.
6. Verify `/login`, `/icon.svg`, authenticated `/`, repository status, Campaign create/checkpoint/read, candidate queue transitions, archive preview, `/assets` and `/publications`.
7. Before enabling the X Adapter, confirm `GET /api/publication-adapters` reports it ready, preview the exact post in Studio, and verify Bilibili remains locked while X is `ready` or `publishing`.
8. Record the deployment URL and publication-operating changes in the campaign receipt.

## 2026-08-11 Drive consumer rollout

- CI run `31498185915` passed lint, strict typecheck, 71 tests, both production builds and the EdgeOne runtime smoke.
- EdgeOne deployment `dp1m6mhbatmu` built commit `6a7dc6a` and became the production deployment.
- The three Drive consumer variables are `Production`-only; API request `edd049e9-88eb-4345-ae36-df01e9450064`
  read them back exactly without logging their values.
- An authenticated owner session loaded `/assets`, displayed the direct-upload interface and produced no browser warning
  or error logs. The BFF rejected cross-origin requests with `403` and same-origin unauthenticated requests with `401`.
- Drive independently completed real WAV and SRT reserve/direct-COS/complete probes before Studio deployment. Browser
  file-selection automation remains conditional on the ChatGPT Chrome extension's file-URL permission; it is not a
  production application permission or a reason to weaken Studio/Drive authorization.
