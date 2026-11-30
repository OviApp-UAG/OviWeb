import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd())
  const apiBase = (env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000'
  const localRegistration = command === 'serve' &&
    (apiBase === '/api' || apiBase === '/api/v1') &&
    /^(https?:\/\/)(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/.test(apiTarget)

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_LOCAL_REGISTRATION': JSON.stringify(localRegistration),
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: {
        // Reuse Django's existing CSRF-cookie bootstrap without adding a backend endpoint.
        '/api/csrf/': {
          target: apiTarget,
          changeOrigin: true,
          rewrite: () => '/admin/login/',
        },
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
