# Authentication and asset boundaries

## Personal access

Studio is publicly reachable but privately usable. It uses the yunle.fun Web SSO v3 flow with an exact production registration:

| Field | Value |
| --- | --- |
| `clientId` | `studio-web` |
| server-derived `appId` | `studio` |
| Origin | `https://studio.yunyoujun.cn` |
| redirect URI | `https://studio.yunyoujun.cn/` |
| scope | `identity:bootstrap` |
| icon | `https://studio.yunyoujun.cn/icon.svg` |

The browser receives a single-use authorization code bound to nonce and PKCE. A transient CloudBase session adopts it and sends an access token, signed identity assertion and nonce to the Studio BFF. The BFF verifies both identities, checks the exact client and app binding, then checks `NUXT_STUDIO_ALLOWED_USER_IDS` before issuing its own HttpOnly cookie.

The CloudBase session is kept only in memory and signed out immediately. Studio never reads or shares the yunle.fun session cookie, refresh token or phone number.

## Asset access

Drive is the only binary-media control plane. Studio must not receive private COS credentials, upload directly to arbitrary object keys or persist signed URLs.

The live Picker integration will use `@yunlefun/assets` after that package and the `/api/v1/library/assets` routes are released. Its current contract covers JPEG, PNG and WebP; video selection needs a later schema and preview-policy extension rather than silently widening the image protocol.

1. Studio opens the first-party Drive Picker with an exact caller origin and request ID.
2. Drive authenticates the user, validates the consumer and lets the user select one asset.
3. Drive returns only `assetId`, authoritative `sha256`, request ID and protocol version.
4. Studio stores the stable reference on the campaign.
5. Preview, download and publication each request a new short-lived access capability from Drive.

This preserves the current host-isolated SSO model and avoids a shared `.yunle.fun` cookie.
