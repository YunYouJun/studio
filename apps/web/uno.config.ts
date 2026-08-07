import {
  defineConfig,
  presetIcons,
  presetWind4,
  transformerDirectives,
  transformerVariantGroup,
} from 'unocss'
import { PLATFORM_ICON_CLASSES } from './app/constants/platforms'

export default defineConfig({
  safelist: Object.values(PLATFORM_ICON_CLASSES),
  shortcuts: {
    'focus-ring': 'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#22d3ee]/30',
    'utility-label': 'font-mono text-[0.68rem] font-700 uppercase tracking-[0.16em]',
  },
  presets: [
    presetIcons({
      extraProperties: {
        'display': 'inline-block',
        'vertical-align': 'middle',
      },
      warn: true,
    }),
    presetWind4(),
  ],
  transformers: [
    transformerDirectives(),
    transformerVariantGroup(),
  ],
})
