import { defineConfig } from 'tsup';

// Gera arquivos JS prontos para o Node; o pacote @orcamentoks/shared (TypeScript) é embutido no bundle.
export default defineConfig({
  entry: { server: 'src/server.ts', migrar: 'src/cli/migrar.ts', seed: 'src/db/seed.ts' },
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: ['@orcamentoks/shared'],
});
