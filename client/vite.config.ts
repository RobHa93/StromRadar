import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Own ports, so StromRadar and ChargeRadar can run side by side in development.
  server: {
    port: 5180,
    proxy: {
      '/api': `http://localhost:${process.env.PORT ?? 3100}`,
    },
  },
});
