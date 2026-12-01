import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Dev-сервер проксирует запросы к Spring Boot.
 *
 * Для браузера фронтенд и API находятся на одном адресе (localhost:5173),
 * поэтому refresh-cookie (HttpOnly, SameSite=Strict, path=/api/auth) работает
 * без настройки CORS. Заголовок Host не подменяется (changeOrigin: false),
 * чтобы Spring видел запрос как same-origin.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.BACKEND_URL || 'http://localhost:8080';
  const proxied = { target, changeOrigin: false };

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': proxied,
        '/actuator': proxied,
        '/swagger-ui': proxied,
        '/swagger-ui.html': proxied,
        '/v3/api-docs': proxied,
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
