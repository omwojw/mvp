import vue from '@vitejs/plugin-vue'

export default { plugins: [vue()], server: { proxy: { '/api': 'http://localhost:8108', '/ws': { target: 'ws://localhost:8108', ws: true } } } }
