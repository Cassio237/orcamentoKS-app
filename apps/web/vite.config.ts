import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rollupOptions: {
      output: {
        // Separa bibliotecas que mudam pouco: o navegador mantém em cache entre versões do app
        manualChunks: {
          react: ['react', 'react-dom', 'react-router'],
          dados: ['@tanstack/react-query', 'zod', 'react-hook-form', '@hookform/resolvers'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Em desenvolvimento, /api é redirecionado para a API (porta 3333)
    proxy: { '/api': 'http://localhost:3333' },
  },
});
