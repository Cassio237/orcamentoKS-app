import type { FastifyBaseLogger, FastifyRequest } from 'fastify';
import { armazenamento, detectarImagem, tipoMime } from './armazenamento';
import { AppError } from './erros';

/** Lê a imagem enviada (multipart, campo "arquivo"), conferindo o tamanho e o tipo real. */
export async function receberImagem(req: FastifyRequest, maxBytes: number) {
  const arquivo = await req.file({ limits: { fileSize: maxBytes, files: 1 } });
  if (!arquivo) throw new AppError(400, 'Envie a imagem no campo "arquivo"');
  const dados = await arquivo.toBuffer();
  const ext = detectarImagem(dados);
  if (!ext) throw new AppError(400, 'Use uma imagem PNG, JPG ou WEBP');
  return { dados, ext };
}

/**
 * Salva com um nome único (o navegador pode guardar em cache para sempre) e devolve a chave.
 * "logo" e "produto" são públicos para quem tem o link (rota /arquivos); "relatorio" só sai pela rota com login.
 */
export async function salvarImagem(empresaId: string, tipo: 'logo' | 'produto' | 'relatorio', { dados, ext }: Awaited<ReturnType<typeof receberImagem>>) {
  const chave = `empresas/${empresaId}/${tipo}-${crypto.randomUUID()}.${ext}`;
  await armazenamento.salvar(chave, dados, tipoMime(ext));
  return chave;
}

/** Apaga arquivos que o banco não usa mais. Uma falha aqui só deixa um arquivo órfão: não derruba a requisição. */
export async function removerArquivos(log: FastifyBaseLogger, ...chaves: (string | null | undefined)[]) {
  for (const chave of chaves) {
    if (chave) await armazenamento.remover(chave).catch((err) => log.warn(err, 'Falha ao remover arquivo'));
  }
}

/** A logo para o PDF. Se faltar ou o armazenamento falhar, o documento sai sem ela. */
export const lerLogo = async (chave: string | null) => (chave ? ((await armazenamento.ler(chave).catch(() => null))?.dados ?? null) : null);
