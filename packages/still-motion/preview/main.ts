import { createApp } from 'vue'
import App from './App.vue'
import '@yunlefun/ui/css'
import './style.css'

const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')
function syncTheme(isDark: boolean) {
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.classList.toggle('ylf-theme-dark', isDark)
  document.documentElement.classList.toggle('ylf-theme-light', !isDark)
}
syncTheme(darkMedia.matches)
darkMedia.addEventListener('change', event => syncTheme(event.matches))

createApp(App).mount('#app')
