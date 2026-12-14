import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE_FILE=1 builds one self-contained index.html (used for the shareable demo).
export default defineConfig({
  // Relative asset paths so the build works under any subpath (e.g. GitHub Pages /kennelkit/).
  base: './',
  plugins: [react(), ...(process.env.SINGLE_FILE ? [viteSingleFile()] : [])],
});
