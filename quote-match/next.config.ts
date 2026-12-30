import type { NextConfig } from 'next'

export default { serverExternalPackages: ['better-sqlite3'], turbopack: { root: __dirname } } satisfies NextConfig
