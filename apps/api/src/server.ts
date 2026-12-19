import { env } from './env';
import { criarApp } from './app';
import { pool } from './db';
import { aplicarMigracoes } from './db/migrar';

if (env.MIGRAR_AO_INICIAR) {
  await aplicarMigracoes();
  console.log('✅ Banco de dados atualizado');
}

const app = await criarApp();

const encerrar = async (sinal: string) => {
  app.log.info(`${sinal} recebido, encerrando...`);
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGINT', () => void encerrar('SIGINT'));
process.on('SIGTERM', () => void encerrar('SIGTERM'));

try {
  await app.listen({ port: env.PORT, host: env.HOST });
} catch (erro) {
  app.log.error(erro);
  process.exit(1);
}
