/** Aplica as migrações e sai. Uso: `pnpm db:migrate` ou `node dist/migrar.js` (na imagem Docker). */
import { aplicarMigracoes } from '../db/migrar';

aplicarMigracoes()
  .then(() => console.log('✅ Migrações aplicadas'))
  .catch((e) => {
    console.error('❌ Falha nas migrações:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
