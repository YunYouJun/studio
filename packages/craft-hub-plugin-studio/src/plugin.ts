import type { CraftHubPlugin, StudioPluginOptions } from './types.js'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createStudioDocumentSpaceProvider } from './document-space-provider.js'
import {
  createStudioPlanningIntegrationProvider,
  STUDIO_PLANNING_INTEGRATION,
} from './planning-integration.js'
import {
  STUDIO_CRAFT_HUB_PLUGIN_ID,
  STUDIO_CRAFT_HUB_PLUGIN_NAME,
  STUDIO_CRAFT_HUB_PLUGIN_VERSION,
  STUDIO_PLANNING_INTEGRATION_ID,
  STUDIO_PLANNING_VIEW_ID,
  STUDIO_WORKBENCH_ID,
} from './types.js'

/** Resolve the Studio repository root from either `src/` or compiled `dist/`. */
export function resolveDefaultStudioRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
}

/** Construct the YunYouJun Studio host extension plugin for Craft Hub. */
export function createStudioCraftHubPlugin(options: StudioPluginOptions = {}): CraftHubPlugin {
  const defaultRoot = resolveDefaultStudioRoot()
  return {
    id: STUDIO_CRAFT_HUB_PLUGIN_ID,
    name: STUDIO_CRAFT_HUB_PLUGIN_NAME,
    version: STUDIO_CRAFT_HUB_PLUGIN_VERSION,
    documentSpaceProviders: [createStudioDocumentSpaceProvider(options, defaultRoot)],
    integrationProviders: [createStudioPlanningIntegrationProvider(options, defaultRoot)],
    integrations: [STUDIO_PLANNING_INTEGRATION],
    workbenches: [
      {
        id: STUDIO_WORKBENCH_ID,
        title: {
          'default': 'Studio',
          'zh-CN': '小云工坊 Studio',
        },
        description: {
          'default': 'Local creative writing spaces, Studio planning queue, and project workspace.',
          'zh-CN': '统一本地创作笔记、Studio 排期候选池与项目工程视图。',
        },
        icon: 'builtin:docs',
        order: 15,
        views: [
          {
            type: 'host',
            view: 'document-spaces',
            group: {
              'default': 'Creative Writing',
              'zh-CN': '灵感与创作',
            },
          },
          {
            type: 'integration',
            plugin: STUDIO_CRAFT_HUB_PLUGIN_ID,
            integration: STUDIO_PLANNING_INTEGRATION_ID,
            view: STUDIO_PLANNING_VIEW_ID,
            group: {
              'default': 'Operations',
              'zh-CN': '排期与运营',
            },
          },
          {
            type: 'host',
            view: 'projects',
            group: {
              'default': 'Engineering',
              'zh-CN': '项目工程',
            },
          },
        ],
      },
    ],
  }
}

export default createStudioCraftHubPlugin()
