import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from '../env';
import { opcoesConexao } from './conexao';
import * as schema from './schema';

// Só usa consultas sem nome (sem "prepared statements" nomeados),
// o que é compatível com poolers em modo transação (Supabase porta 6543, PgBouncer).
export const pool = new pg.Pool({ ...opcoesConexao(env.DATABASE_URL), max: env.DATABASE_POOL_MAX });
pool.on('error', (e) => console.error('Erro em conexão ociosa do banco:', e.message));

export const db = drizzle(pool, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export { schema };
