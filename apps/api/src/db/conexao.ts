import type { PoolConfig } from 'pg';
import { env, lerCertificadoCa } from '../env';

/**
 * Opções de conexão independentes de provedor (Supabase, RDS, Neon, local...).
 * - SSL desligado: banco local / rede privada.
 * - SSL ligado sem CA: conexão criptografada, sem verificar o certificado.
 * - SSL ligado com CA: criptografada e verificada (recomendado em produção).
 */
export function opcoesConexao(url: string): PoolConfig {
  const ca = lerCertificadoCa();
  return {
    connectionString: url,
    ssl: env.DATABASE_SSL ? (ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false }) : undefined,
    // Mantém conexões vivas atrás de NAT/poolers que derrubam conexões ociosas
    keepAlive: true,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };
}
