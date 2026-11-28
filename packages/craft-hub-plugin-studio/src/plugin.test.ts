import { describe, expect, it } from 'vitest'
import { createStudioCraftHubPlugin, resolveDefaultStudioRoot } from './plugin.js'
import {
  STUDIO_CRAFT_HUB_PLUGIN_ID,
  STUDIO_PLANNING_INTEGRATION_ID,
  STUDIO_WORKBENCH_ID,
} from './types.js'

describe('createStudioCraftHubPlugin', () => {
  it('contributes document space provider, planning integration, and unified Studio workbench', async () => {
    const defaultRoot = resolveDefaultStudioRoot()
    const plugin = createStudioCraftHubPlugin({ studioRoot: defaultRoot, includeDocsSpace: false })

    expect(plugin.id).toBe(STUDIO_CRAFT_HUB_PLUGIN_ID)
    expect(plugin.documentSpaceProviders).toHaveLength(1)
    expect(plugin.integrationProviders).toHaveLength(1)
    expect(plugin.integrations?.map(item => item.id)).toEqual([STUDIO_PLANNING_INTEGRATION_ID])
    expect(plugin.workbenches).toMatchObject([
      {
        id: STUDIO_WORKBENCH_ID,
        views: [
          { type: 'host', view: 'document-spaces' },
          {
            type: 'integration',
            plugin: STUDIO_CRAFT_HUB_PLUGIN_ID,
            integration: STUDIO_PLANNING_INTEGRATION_ID,
          },
          { type: 'host', view: 'projects' },
        ],
      },
    ])

    await plugin.documentSpaceProviders?.[0]?.close?.()
  })
})
