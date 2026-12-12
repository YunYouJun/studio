import type { Theme as VitePressTheme } from 'vitepress'
import Theme from 'vitepress-theme-yunlefun'
import StudioLanding from './components/StudioLanding.vue'
import 'vitepress-theme-yunlefun/style.css'
import 'vitepress-theme-yunlefun/workbench.css'
import './studio-variant.css'

export default {
  ...Theme,
  enhanceApp(ctx) {
    Theme.enhanceApp?.(ctx)
    ctx.app.component('StudioLanding', StudioLanding)
  },
} satisfies VitePressTheme
