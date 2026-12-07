import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost' } },
    setupFiles: ['./vitest.setup.js'],
    include: ['app/**/*.test.{js,jsx}'],
    clearMocks: true,
    restoreMocks: true,
  },
});
