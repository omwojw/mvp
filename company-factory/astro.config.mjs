import { defineConfig } from 'astro/config'

export default defineConfig({ site: 'https://example.com', i18n: { defaultLocale: 'ko', locales: ['ko', 'en'] }, devToolbar: { enabled: false } })
