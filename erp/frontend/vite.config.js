export default {
  esbuild: { jsx: 'automatic' },
  build: { outDir: '../src/main/resources/static', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:8105' } },
}
