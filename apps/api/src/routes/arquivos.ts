import type { FastifyInstance } from 'fastify';
import { armazenamento } from '../lib/armazenamento';

/**
 * Entrega logos e fotos de produtos (fotos de relatório exigem login: ver routes/relatorio.ts). As chaves têm um UUID aleatório,
 * então não dá para adivinhar. Como o nome nunca se repete, o cache pode ser permanente.
 */
export async function rotasArquivos(app: FastifyInstance) {
  app.get<{ Params: { '*': string } }>('/*', async (req, reply) => {
    const chave = req.params['*'];
    if (!/^empresas\/[0-9a-f-]{36}\/(logo|produto)-[0-9a-f-]{36}\.(png|jpg|webp)$/.test(chave)) {
      return reply.status(404).send({ erro: 'Arquivo não encontrado' });
    }
    const arquivo = await armazenamento.ler(chave);
    if (!arquivo) return reply.status(404).send({ erro: 'Arquivo não encontrado' });
    return reply
      .header('Content-Type', arquivo.tipo)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .send(arquivo.dados);
  });
}
