import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Order matters: more specific subpath alias before the bare-package alias.
    alias: [
      {
        find: '@payments/react/styles.css',
        replacement: path.resolve(__dirname, '../../client/src/styles.css'),
      },
      {
        find: '@payments/react',
        replacement: path.resolve(__dirname, '../../client/src/index.js'),
      },
    ],
  },
  server: { port: 5173 },
});
