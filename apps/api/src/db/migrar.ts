import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../env';
import { opcoesConexao } from './conexao';

/** Número fixo da trava: só uma instância migra por vez, as outras esperam. */
const TRAVA_MIGRACAO = 72_617_001;

/** Procura a pasta drizzle/ tanto rodando com tsx (src/db) quanto compilado (dist). */
export function pastaMigracoes() {
  const aqui = dirname(fileURLToPath(import.meta.url));
  const candidatas = [resolve(aqui, '../../drizzle'), resolve(aqui, '../drizzle'), resolve(process.cwd(), 'drizzle')];
  const pasta = candidatas.find((p) => existsSync(resolve(p, 'meta/_journal.json')));
  if (!pasta) throw new Error('Pasta de migrações "drizzle" não encontrada');
  return pasta;
}

/**
 * Aplica as migrações usando uma conexão dedicada (DATABASE_URL_MIGRACAO, se houver).
 * A trava (advisory lock) evita que duas instâncias subindo juntas migrem ao mesmo tempo.
 * Observação: a trava de sessão exige conexão direta; com pooler em modo transação use DATABASE_URL_MIGRACAO.
 */
export async function aplicarMigracoes() {
  const url = env.DATABASE_URL_MIGRACAO ?? env.DATABASE_URL;
  if (/:6543\//.test(url)) {
    throw new Error(
      'As migrações precisam de uma conexão em modo sessão ou direta (porta 5432). ' +
        'A porta 6543 (pooler em modo transação) não suporta a trava usada. Defina DATABASE_URL_MIGRACAO.',
    );
  }
  const cliente = new pg.Client(opcoesConexao(url));
  await cliente.connect();
  try {
    await cliente.query('SELECT pg_advisory_lock($1)', [TRAVA_MIGRACAO]);
    await migrate(drizzle(cliente), { migrationsFolder: pastaMigracoes() });
  } finally {
    await cliente.query('SELECT pg_advisory_unlock($1)', [TRAVA_MIGRACAO]).catch(() => {});
    await cliente.end();
  }
}
