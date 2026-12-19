import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:4100' } },
    // Solo lo que la web importa. El resto del repositorio incluye la base local y las claves de la demostración.
    fs: { allow: ['.', '../nucleo', '../node_modules'] },
  },
});
