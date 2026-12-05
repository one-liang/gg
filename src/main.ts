import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import './styles/base.css'
import { installSoundUnlock } from './core/sound'
import { router } from './router'
import { getSound } from './stores/settings'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')

installSoundUnlock(getSound())
