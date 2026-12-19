import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../env';

/**
 * Armazenamento de arquivos independente de provedor.
 * - local: pasta no disco (use um volume persistente no Docker).
 * - s3: AWS S3 ou qualquer compatível (Supabase Storage, Cloudflare R2, MinIO...).
 * Os arquivos são sempre entregues pela própria API, então o bucket pode ser privado.
 */
export interface Armazenamento {
  salvar(chave: string, dados: Buffer, tipo: string): Promise<void>;
  ler(chave: string): Promise<{ dados: Buffer; tipo: string } | null>;
  remover(chave: string): Promise<void>;
}

const TIPOS: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

function local(): Armazenamento {
  const raiz = resolve(env.ARMAZENAMENTO_DIR);
  const caminho = (chave: string) => {
    const p = resolve(raiz, chave);
    if (!p.startsWith(raiz + sep)) throw new Error('Chave de arquivo inválida');
    return p;
  };
  return {
    async salvar(chave, dados) {
      await mkdir(dirname(caminho(chave)), { recursive: true });
      await writeFile(caminho(chave), dados);
    },
    async ler(chave) {
      try {
        const dados = await readFile(caminho(chave));
        return { dados, tipo: TIPOS[chave.split('.').pop() ?? ''] ?? 'application/octet-stream' };
      } catch {
        return null;
      }
    },
    async remover(chave) {
      await rm(caminho(chave), { force: true });
    },
  };
}

function s3(): Armazenamento {
  const cliente = new S3Client({
    region: env.S3_REGIAO,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: env.S3_ACCESS_KEY_ID ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } : undefined,
  });
  const Bucket = env.S3_BUCKET;
  return {
    async salvar(chave, dados, tipo) {
      await cliente.send(new PutObjectCommand({ Bucket, Key: chave, Body: dados, ContentType: tipo }));
    },
    async ler(chave) {
      try {
        const r = await cliente.send(new GetObjectCommand({ Bucket, Key: chave }));
        if (!r.Body) return null;
        return { dados: Buffer.from(await r.Body.transformToByteArray()), tipo: r.ContentType ?? 'application/octet-stream' };
      } catch (e) {
        if ((e as { name?: string }).name === 'NoSuchKey') return null;
        throw e;
      }
    },
    async remover(chave) {
      await cliente.send(new DeleteObjectCommand({ Bucket, Key: chave }));
    },
  };
}

export const armazenamento: Armazenamento = env.ARMAZENAMENTO === 's3' ? s3() : local();

/**
 * Descobre o tipo real da imagem pelos primeiros bytes (não confia na extensão nem no navegador).
 * SVG não é aceito: pode conter scripts.
 */
export function detectarImagem(dados: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (dados.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (dados[0] === 0xff && dados[1] === 0xd8 && dados[2] === 0xff) return 'jpg';
  if (dados.subarray(0, 4).toString('ascii') === 'RIFF' && dados.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

export const tipoMime = (ext: string) => TIPOS[ext] ?? 'application/octet-stream';
