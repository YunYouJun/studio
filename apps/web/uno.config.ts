import {
  defineConfig,
  presetWind4,
  transformerDirectives,
  transformerVariantGroup,
} from 'unocss'

export default defineConfig({
  shortcuts: {
    'focus-ring': 'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#5969ff]/30',
    'utility-label': 'font-mono text-[0.68rem] font-700 uppercase tracking-[0.16em]',
  },
  presets: [
    presetWind4(),
  ],
  transformers: [
    transformerDirectives(),
    transformerVariantGroup(),
  ],
})
