import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Сайт публикуется на собственном домене egorovdnikita.ru.
export default defineConfig({
  base: '/',
  // Этот адрес разрешён в chat/wrangler.toml. Не уходим молча на другой порт.
  preview: { host: 'localhost', port: 5180, strictPort: true },
  plugins: [react()],
});
