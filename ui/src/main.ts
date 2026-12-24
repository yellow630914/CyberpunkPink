import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { backGuard, router } from './router'
import { installEntryGuard } from './lib/entry'
import { useEngine } from './stores/engine'
import { flushOnLeave } from './stores/saves'
import './styles/tokens.css'
import './styles/base.css'
import './styles/motion.css'
import './styles/image.css'

const pinia = createPinia()
const app = createApp(App).use(pinia)
// 打開遊戲先到標題畫面：沒有進行中的局（主角還不存在）時，遊戲裡的頁面一律導回 #/title（router.ts 的 entryRedirect）
installEntryGuard(router, () => useEngine().hasCharacter)
flushOnLeave(router)
app.provide('backGuard', backGuard).use(router).mount('#app')
