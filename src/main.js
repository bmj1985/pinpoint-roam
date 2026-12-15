import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './style.css'
import App from './App.vue'
import { count } from './lib/usage'

const start = (Root) => createApp(Root).use(createPinia()).mount('#app')

// The stats page is its own download, so players never fetch it.
if (/^\/admin\/?$/.test(window.location.pathname)) import('./components/admin/AdminPage.vue').then((m) => start(m.default))
else {
  start(App)
  count({ visits: 1 })
}
