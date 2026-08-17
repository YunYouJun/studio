import type { Campaign, CampaignArchiveRecord, PlatformId, PublicationPack } from '@yunyoujun/studio-core'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'

export type NotificationDeliveryStatus = 'disabled' | 'failed' | 'sent'

export interface NotificationDelivery {
  detail: string
  status: NotificationDeliveryStatus
}

export interface FeishuApprovalNotificationInput {
  appOrigin: string
  campaign: Campaign
  pack: PublicationPack
  platform: PlatformId
}

export interface FeishuArchiveApprovalNotificationInput {
  appOrigin: string
  archive: CampaignArchiveRecord
  campaign: Campaign
}

type FeishuFetch = (input: string, init: RequestInit) => Promise<Response>

function escapeMarkdown(value: string): string {
  return value.replace(/([\\`*_[\]<>])/g, '\\$1')
}

export function createFeishuApprovalCard(input: FeishuApprovalNotificationInput) {
  const platform = PLATFORM_LABELS[input.platform]
  const approvalUrl = new URL('/publications', input.appOrigin)
  approvalUrl.searchParams.set('campaign', input.campaign.id)
  const assetLine = input.pack.assetIds.length
    ? `${input.pack.assetIds.length} 项素材已绑定 SHA-256`
    : '纯文本发布包，无二进制素材'

  return {
    msg_type: 'interactive',
    card: {
      schema: '2.0',
      config: {
        update_multi: true,
      },
      header: {
        title: {
          tag: 'plain_text',
          content: `待审批 · ${input.campaign.title}`,
        },
        subtitle: {
          tag: 'plain_text',
          content: `${platform} / REV ${input.campaign.revision}`,
        },
        template: 'turquoise',
        padding: '12px 16px 12px 16px',
      },
      body: {
        padding: '16px',
        vertical_spacing: '12px',
        elements: [
          {
            tag: 'markdown',
            element_id: 'pack_summary',
            content: `**${escapeMarkdown(input.pack.title)}**\n\n${escapeMarkdown(input.pack.summary)}`,
            text_align: 'left',
            text_size: 'normal',
          },
          {
            tag: 'column_set',
            element_id: 'pack_facts',
            flex_mode: 'bisect',
            horizontal_spacing: '12px',
            columns: [
              {
                tag: 'column',
                width: 'weighted',
                weight: 1,
                elements: [{
                  tag: 'markdown',
                  element_id: 'pack_platform',
                  content: `**平台**\n${platform}`,
                }],
              },
              {
                tag: 'column',
                width: 'weighted',
                weight: 1,
                elements: [{
                  tag: 'markdown',
                  element_id: 'pack_revision',
                  content: `**内容版本**\nREV ${input.campaign.revision}`,
                }],
              },
            ],
          },
          {
            tag: 'div',
            element_id: 'asset_note',
            text: {
              tag: 'plain_text',
              element_id: 'asset_note_text',
              content: `${assetLine} · ${input.pack.contentHash.slice(0, 12)}…`,
              text_color: 'grey',
              text_size: 'notation',
            },
          },
          {
            tag: 'button',
            element_id: 'open_approval',
            text: {
              tag: 'plain_text',
              content: '打开 Studio 完成人工批准',
            },
            type: 'primary',
            width: 'fill',
            behaviors: [{
              type: 'open_url',
              default_url: approvalUrl.toString(),
            }],
          },
        ],
      },
    },
  }
}

export function createFeishuArchiveApprovalCard(input: FeishuArchiveApprovalNotificationInput) {
  const approvalUrl = new URL('/publications', input.appOrigin)
  approvalUrl.searchParams.set('campaign', input.campaign.id)
  approvalUrl.searchParams.set('archive', input.archive.archiveId)
  const platformCount = input.archive.deliverables.filter(deliverable => deliverable.kind === 'platform').length
  const handoffCount = input.archive.deliverables.filter(deliverable => deliverable.kind === 'handoff').length
  return {
    msg_type: 'interactive',
    card: {
      schema: '2.0',
      config: { update_multi: true },
      header: {
        title: { tag: 'plain_text', content: `待审批 · ${input.campaign.title}` },
        subtitle: { tag: 'plain_text', content: `归档 ${input.archive.archiveVersion}` },
        template: 'turquoise',
        padding: '12px 16px 12px 16px',
      },
      body: {
        padding: '16px',
        vertical_spacing: '12px',
        elements: [
          {
            tag: 'markdown',
            element_id: 'archive_summary',
            content: `**一次审批全部所选内容**\n\n${platformCount} 个平台 · ${handoffCount} 个交接 · ${input.archive.deliverables.length} 项交付物`,
          },
          {
            tag: 'div',
            element_id: 'archive_hash',
            text: {
              tag: 'plain_text',
              element_id: 'archive_hash_text',
              content: `MANIFEST ${input.archive.manifestHash.slice(0, 16)}…`,
              text_color: 'grey',
              text_size: 'notation',
            },
          },
          {
            tag: 'button',
            element_id: 'open_archive_approval',
            text: { tag: 'plain_text', content: '打开 Studio 审批此归档' },
            type: 'primary',
            width: 'fill',
            behaviors: [{ type: 'open_url', default_url: approvalUrl.toString() }],
          },
        ],
      },
    },
  }
}

export async function sendFeishuApprovalNotification(
  webhookUrl: string,
  input: FeishuApprovalNotificationInput,
  fetcher: FeishuFetch = fetch,
): Promise<NotificationDelivery> {
  if (!webhookUrl) {
    return {
      detail: 'Feishu bot webhook is not configured',
      status: 'disabled',
    }
  }

  try {
    const response = await fetcher(webhookUrl, {
      body: JSON.stringify(createFeishuApprovalCard(input)),
      headers: { 'content-type': 'application/json; charset=utf-8' },
      method: 'POST',
    })
    const result = await response.json() as { code?: number, msg?: string }
    if (!response.ok || result.code !== 0) {
      return {
        detail: result.msg || `Feishu bot returned HTTP ${response.status}`,
        status: 'failed',
      }
    }

    return {
      detail: 'Feishu approval card sent',
      status: 'sent',
    }
  }
  catch (error) {
    return {
      detail: error instanceof Error ? error.message : 'Feishu bot request failed',
      status: 'failed',
    }
  }
}

export async function sendFeishuArchiveApprovalNotification(
  webhookUrl: string,
  input: FeishuArchiveApprovalNotificationInput,
  fetcher: FeishuFetch = fetch,
): Promise<NotificationDelivery> {
  if (!webhookUrl)
    return { detail: 'Feishu bot webhook is not configured', status: 'disabled' }
  try {
    const response = await fetcher(webhookUrl, {
      body: JSON.stringify(createFeishuArchiveApprovalCard(input)),
      headers: { 'content-type': 'application/json; charset=utf-8' },
      method: 'POST',
    })
    const result = await response.json() as { code?: number, msg?: string }
    if (!response.ok || result.code !== 0) {
      return {
        detail: result.msg || `Feishu bot returned HTTP ${response.status}`,
        status: 'failed',
      }
    }
    return { detail: 'Feishu archive approval card sent', status: 'sent' }
  }
  catch (error) {
    return {
      detail: error instanceof Error ? error.message : 'Feishu bot request failed',
      status: 'failed',
    }
  }
}
