# Local access and asset boundaries

## Local loopback boundary

Studio runs locally on loopback (`http://localhost:3000` via `pnpm studio`) without external SSO or public multi-user hosting:

- Non-loopback hosts are rejected with HTTP 403 (`Studio is only accessible from localhost`).
- Mutating requests require an exact loopback `Origin` header (`assertStudioSameOrigin`).
- Automation requests (e.g. repository-local Skills) authenticate on loopback via `Authorization: Bearer <NUXT_STUDIO_AUTOMATION_TOKEN>`.
- All local records use the configured `NUXT_STUDIO_USER_ID` (defaulting to `studio-local-user`).

## Asset access

Drive is the only binary-media control plane when uploading or publishing managed assets. Studio must not receive private COS credentials, upload directly to arbitrary object keys or persist signed URLs.

1. Studio stores stable asset references (`assetId` and authoritative `sha256`) on the campaign.
2. Preview, download and publication each request a short-lived access capability from Drive when configured.
3. For cross-machine file libraries (references, shared PSDs, renders, and local control backups), use `YunYouJun-Videos/` via `pnpm references:sync`, `pnpm assets:sync`, and `pnpm control:sync`.
