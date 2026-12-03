# Feishu approval notifications

Studio can notify a Feishu group when a publication pack becomes ready for review. The card is informational: its primary button opens the authenticated Studio approval desk, and no Feishu callback can approve or publish content.

## Bot setup

1. Add a custom bot to the private creator-operations group.
2. Enable the bot security options required by the group, then copy its webhook URL.
3. Add the webhook to your local server environment (`.env.local` or shell environment before running `pnpm studio`):

```dotenv
NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL=https://open.feishu.cn/open-apis/bot/v2/hook/...
```

Never prefix this value with `NUXT_PUBLIC_`, commit it, include it in a receipt or expose it to the browser. Leaving the variable empty disables Feishu delivery without blocking publication-pack persistence.

## Card behavior

Studio sends a Feishu Card JSON 2.0 payload containing:

- campaign title and revision;
- target platform;
- publication-pack title and approval summary;
- bound asset count and abbreviated content hash;
- a button linking to `/publications?campaign=<campaign-id>`.

The card uses the `turquoise` header style and compact two-column facts. User-authored text is escaped before it enters Markdown. Delivery failures create a failed `notification` receipt but do not discard the prepared pack.

## Approval boundary

The human approval is recorded only by Studio. Approval binds the authenticated Studio UID, campaign revision, platform, pack hash, asset SHA-256 values and a 30-minute expiry. Future platform adapters must call the shared approval gate before using any publishing credential.

If approving directly inside Feishu becomes necessary later, migrate to a Feishu app bot, validate callback signatures and map the operator `open_id` to the Studio allowlist. Do not grant a custom group webhook publishing authority.

Official references: [send cards with a custom bot](https://open.feishu.cn/document/feishu-cards/quick-start/send-message-cards-with-custom-bot?lang=zh-CN), [Card JSON 2.0 changes](https://open.feishu.cn/document/feishu-cards/card-json-v2-breaking-changes-release-notes).
