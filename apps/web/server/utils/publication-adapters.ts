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
      browserHandoff: true,
      configured: xConfigured && driveConfigured,
      detail: !xConfigured
        ? 'X API 凭据未配置；可改用人工确认后的浏览器接力发布'
        : !driveConfigured
            ? 'Studio→Drive 私有素材读取凭据未配置；可改用浏览器接力发布'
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
