import { createRouter, createWebHashHistory } from 'vue-router'

import { useUi } from './stores/ui'
import { FULL_PAGES, type FullPage } from './lib/fullPages'

export { FULL_PAGES }
export type { FullPage }

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: () => import('./screens/MainScreen.vue') },
    { path: '/title', component: () => import('./screens/TitleScreen.vue') },
    { path: '/newgame', component: () => import('./screens/NewGameScreen.vue') },
    { path: '/editor', component: () => import('./screens/WorldEditorScreen.vue') },
    { path: '/workshop', component: () => import('./screens/AiWorkshopScreen.vue') },
    { path: '/home', redirect: () => { useUi().homeOpen = true; return '/' } }, // 舊路由（相容）：家園在主畫面裡（0az）
    { path: '/subnet', component: () => import('./screens/SubnetScreen.vue') },
    { path: '/site', component: () => import('./screens/SiteScreen.vue') },
    { path: '/outside', component: () => import('./screens/OutsideScreen.vue') },
    { path: '/commission', component: () => import('./screens/CommissionScreen.vue') },
    { path: '/combat', component: () => import('./screens/CombatScreen.vue') },
    { path: '/netcombat', component: () => import('./screens/NetCombatScreen.vue') },
    { path: '/opinion', component: () => import('./screens/OpinionScreen.vue') },
    { path: '/scene', component: () => import('./screens/AdultSceneScreen.vue') },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
