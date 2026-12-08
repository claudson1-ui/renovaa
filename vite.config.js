import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O nome entre as barras precisa ser igual ao nome do repositório no GitHub
export default defineConfig({
  base: '/renovaa/',
  plugins: [react()],
});
