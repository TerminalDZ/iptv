import './styles/main.css'
import './styles/board.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { loadCore } from './core/chess'
import { startOffline } from './lib/offline'
import { router } from './router'
import { useProfile } from './stores/profile'
import { useSettings } from './stores/settings'
import { useStudy } from './stores/study'

const app = createApp(App).use(createPinia()).use(router)
await Promise.all([loadCore(), useSettings().load(), useProfile().load(), useStudy().load()])
app.mount('#app')
startOffline()
