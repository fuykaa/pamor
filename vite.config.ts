import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Port dikunci: data latihan tersimpan di localStorage yang terikat ke alamat + port.
// Kalau port berpindah, progres terlihat seperti hilang.
export default defineConfig({
  plugins: [react()],
  server: { port: 5199, strictPort: true },
  preview: { port: 5199, strictPort: true },
});
