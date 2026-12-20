import { readFileSync, existsSync } from 'node:fs';
import { z } from 'zod';

/**
 * Toda configuração que muda de um host para outro mora aqui.
 * Trocar de hospedagem = trocar variáveis de ambiente, nunca código.
 */

const bool = (padrao: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(padrao)
    .transform((v) => v === 'true');

const vazioParaUndefined = (v: unknown) => (v === '' ? undefined : v);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().default(3333),
    HOST: z.string().default('0.0.0.0'),

    // ---------- Banco ----------
    /** Conexão usada pela aplicação. No Supabase pode ser a do pooler (porta 6543). */
    DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
    /** Conexão usada só nas migrações. No Supabase use a conexão direta/sessão (porta 5432). Vazio = DATABASE_URL. */
    DATABASE_URL_MIGRACAO: z.preprocess(vazioParaUndefined, z.string().optional()),
    /** Conectar com SSL (obrigatório em Supabase, RDS, Neon...). */
    DATABASE_SSL: bool('false'),
    /** Certificado da autoridade (conteúdo PEM ou caminho do arquivo). Se informado, o certificado do servidor é verificado. */
    DATABASE_SSL_CA: z.preprocess(vazioParaUndefined, z.string().optional()),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    /** Aplica as migrações ao iniciar. Seguro com várias instâncias (usa trava no banco). */
    MIGRAR_AO_INICIAR: bool('true'),

    // ---------- Autenticação ----------
    JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
    /** Validade do token de acesso (curto). */
    ACESSO_EXPIRA_EM: z.string().default('15m'),
    /** Validade da sessão (token de renovação), em dias. */
    SESSAO_DIAS: z.coerce.number().int().min(1).max(365).default(30),
    /** Domínio do cookie de sessão. Ex.: ".meusite.com.br" quando site e API estão em subdomínios diferentes. */
    COOKIE_DOMINIO: z.preprocess(vazioParaUndefined, z.string().optional()),
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    PERMITIR_CADASTRO: bool('true'),

    // ---------- URLs ----------
    /** Endereço do site (usado nos links dos e-mails). Ex.: https://app.meusite.com.br */
    APP_URL: z.string().url().default('http://localhost:5173'),
    /** Origens extras liberadas no CORS (site em outro domínio), separadas por vírgula. */
    CORS_ORIGIN: z.string().default(''),
    /** Pasta com o build do site. Se existir, a API também serve o site. Vazio = só API. */
    WEB_DIST: z.string().default(''),

    // ---------- E-mail ----------
    /** "console" mostra os e-mails no log (desenvolvimento). "smtp" envia de verdade. */
    EMAIL_DRIVER: z.enum(['console', 'smtp']).default('console'),
    EMAIL_REMETENTE: z.string().default('OrçamentoKS <nao-responda@localhost>'),
    SMTP_HOST: z.string().default(''),
    SMTP_PORT: z.coerce.number().default(587),
    SMTP_SEGURO: bool('false'),
    SMTP_USUARIO: z.string().default(''),
    SMTP_SENHA: z.string().default(''),

    // ---------- Arquivos ----------
    /** "local" grava em disco. "s3" usa qualquer serviço compatível (AWS S3, Supabase Storage, Cloudflare R2, MinIO). */
    ARMAZENAMENTO: z.enum(['local', 's3']).default('local'),
    ARMAZENAMENTO_DIR: z.string().default('./armazenamento'),
    S3_BUCKET: z.string().default(''),
    S3_REGIAO: z.string().default('us-east-1'),
    /** Deixe vazio para AWS. Preencha para outros provedores (Supabase, R2, MinIO). */
    S3_ENDPOINT: z.preprocess(vazioParaUndefined, z.string().url().optional()),
    S3_ACCESS_KEY_ID: z.string().default(''),
    S3_SECRET_ACCESS_KEY: z.string().default(''),
    S3_FORCE_PATH_STYLE: bool('false'),

    // ---------- Infra ----------
    /** Se definido, o limite de requisições é compartilhado entre instâncias via Redis. */
    REDIS_URL: z.preprocess(vazioParaUndefined, z.string().optional()),
    LOG_LEVEL: z.preprocess(vazioParaUndefined, z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional()),
  })
  .superRefine((e, ctx) => {
    if (e.EMAIL_DRIVER === 'smtp' && !e.SMTP_HOST) ctx.addIssue({ code: 'custom', path: ['SMTP_HOST'], message: 'Obrigatório com EMAIL_DRIVER=smtp' });
    if (e.ARMAZENAMENTO === 's3' && !e.S3_BUCKET) ctx.addIssue({ code: 'custom', path: ['S3_BUCKET'], message: 'Obrigatório com ARMAZENAMENTO=s3' });
    if (e.COOKIE_SAMESITE === 'none' && e.NODE_ENV !== 'production')
      ctx.addIssue({ code: 'custom', path: ['COOKIE_SAMESITE'], message: '"none" exige HTTPS; use só em produção' });
  });

const resultado = schema.safeParse(process.env);
if (!resultado.success) {
  console.error('❌ Variáveis de ambiente inválidas:');
  for (const issue of resultado.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = resultado.data;
export const emProducao = env.NODE_ENV === 'production';

/** Lê o certificado da CA: aceita o conteúdo PEM direto ou um caminho de arquivo. */
export function lerCertificadoCa(): string | undefined {
  const v = env.DATABASE_SSL_CA;
  if (!v) return undefined;
  if (v.includes('-----BEGIN')) return v.replace(/\\n/g, '\n');
  if (existsSync(v)) return readFileSync(v, 'utf8');
  throw new Error('DATABASE_SSL_CA não é um certificado PEM nem um arquivo existente');
}
