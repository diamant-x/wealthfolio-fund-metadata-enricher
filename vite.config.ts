import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const hostProvidedDependencies = [
  '@wealthfolio/addon-sdk',
  '@wealthfolio/ui',
  'react',
  'react-dom',
  'react-dom/client',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
];

export default defineConfig({
  plugins: [react({ jsxRuntime: 'automatic' })],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    target: ['chrome107', 'edge107', 'firefox104', 'safari16'],
    lib: {
      entry: 'src/index.tsx',
      formats: ['es'],
      fileName: () => 'addon.js',
    },
    outDir: 'dist',
    rollupOptions: {
      external: hostProvidedDependencies,
    },
  },
});
