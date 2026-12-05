import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'

// GitHub Pages 是靜態主機，用 hash 路由，重新整理任何頁面都不會 404。
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/play/:id', name: 'play', component: () => import('./views/PlayView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
