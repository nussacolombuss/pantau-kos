import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// `vite build` = aplikasi Android (dist/).
// `vite build --mode artifact` = satu bundle untuk Artifact claude.ai (dist-artifact/),
// font dari Google Fonts dan tanpa potongan file terpisah.
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: './',
    resolve: artifact
      ? { alias: [{ find: /^\.\/fonts\.js$/, replacement: fileURLToPath(new URL('./src/fonts-artifact.js', import.meta.url)) }] }
      : {},
    build: {
      outDir: artifact ? 'dist-artifact' : 'dist',
      target: 'es2020',
      assetsInlineLimit: artifact ? 100000000 : 4096,
      cssCodeSplit: !artifact,
      rollupOptions: artifact ? { output: { inlineDynamicImports: true } } : {},
    },
    server: { port: 5188, watch: { ignored: ['**/android/**', '**/dist/**', '**/dist-artifact/**'] } },
  };
});
