import type { H3Event } from 'h3'
import type { PublicationAdapterSnapshot } from '../../shared/publication-adapters'
import { useRuntimeConfig } from '#imports'
import { getStudioDriveConsumer } from './drive-consumer'
import { createXPublicationAdapter, isXPublicationAdapterConfigured } from './x-publication-adapter'

export function getPublicationAdapterSnapshot(event: H3Event): PublicationAdapterSnapshot {
  const config = useRuntimeConfig(event)
  const xConfigured = isXPublicationAdapterConfigured({
    clientId: String(config.studioXClientId || ''),
    clientSecret: String(config.studioXClientSecret || ''),
    refreshToken: String(config.studioXRefreshToken || ''),
  })
  const driveConfigured = Boolean(
    String(config.studioDriveApiBase || '')
    && String(config.studioDriveConsumerCredential || '')
    && String(config.studioDriveSpaceId || ''),
  )
  return {
    x: {
      configured: xConfigured && driveConfigured,
      detail: !xConfigured
        ? '缺少 X OAuth 2.0 Client ID、Client Secret 或 offline.access Refresh Token'
        : !driveConfigured
            ? '缺少 Studio→Drive 私有素材读取凭据'
            : 'X OAuth 与 Drive 精确素材读取通道已配置',
    },
  }
}

export function getXPublicationAdapter(event: H3Event, delegatedUserId: string) {
  const config = useRuntimeConfig(event)
  return createXPublicationAdapter({
    config: {
      clientId: String(config.studioXClientId || ''),
      clientSecret: String(config.studioXClientSecret || ''),
      refreshToken: String(config.studioXRefreshToken || ''),
    },
    drive: getStudioDriveConsumer(event, delegatedUserId),
  })
}
