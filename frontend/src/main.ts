import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
import { config } from 'md-editor-v3'
import hljs from 'highlight.js/lib/common'
import 'highlight.js/styles/github.css'
import App from './App.vue'
import router from './router'
import './style.css'

// Markdown 全局配置：本地代码高亮（不拉 CDN）+ 站外链接新窗口
config({
  editorExtensions: {
    highlight: { instance: hljs },
  },
  markdownItConfig(md) {
    const originalLinkOpen = md.renderer.rules.link_open
    md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
      const token = tokens[idx]
      const href = token.attrGet('href') ?? ''
      const isInternal = href.startsWith('/') || href.startsWith('#')
      const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(href)
      const isProtocolRelative = href.startsWith('//')

      // 没写协议的裸域名（如 www.example.com）补上 https://，否则会被当成站内相对路径
      let resolved = href
      if (
        !isInternal &&
        !hasScheme &&
        !isProtocolRelative &&
        /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#].*)?$/i.test(href)
      ) {
        resolved = `https://${href}`
      }

      if (!isInternal && (/^https?:\/\//i.test(resolved) || resolved.startsWith('//'))) {
        if (resolved !== href) token.attrSet('href', resolved)
        token.attrSet('target', '_blank')
        token.attrSet('rel', 'noopener noreferrer')
      }

      return originalLinkOpen
        ? originalLinkOpen(tokens, idx, options, env, self)
        : self.renderToken(tokens, idx, options)
    }
  },
})

const app = createApp(App)

for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component)
}

app.use(ElementPlus, { locale: zhCn })
app.use(router)
app.use(createPinia())
app.mount('#app')
