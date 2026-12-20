import pg from 'pg';
import { env } from '../env';
import { opcoesConexao } from '../db/conexao';

/** Testa a conexão com o banco (só leitura): não cria nem altera nada. */
const cliente = new pg.Client(opcoesConexao(env.DATABASE_URL));
cliente.on('error', () => {});

try {
  await cliente.connect();
  const { rows } = await cliente.query(
    `select current_database() as banco, current_setting('server_version') as versao,
            (select count(*)::int from information_schema.tables where table_schema = 'public') as tabelas`,
  );
  console.log(`✅ Conectado ao banco "${rows[0].banco}" (PostgreSQL ${rows[0].versao}, ${rows[0].tabelas} tabelas em public)`);
} catch (e) {
  const erro = e as Error & { code?: string };
  console.error(`❌ Falha na conexão: ${erro.code ?? ''} ${erro.message}`);
  process.exitCode = 1;
} finally {
  await cliente.end().catch(() => {});
}
