import type { FastifyInstance } from 'fastify';
import { and, asc, eq, sql } from 'drizzle-orm';
import { FOTO_MAX_BYTES, RELATORIO_MAX_FOTOS, relatorioFotoSchema, relatorioOrdemSchema, relatorioSchema } from '@orcamentoks/shared';
import { db, type Tx } from '../db';
import { orcamentos, relatorioFotos, relatoriosTecnicos } from '../db/schema';
import { armazenamento } from '../lib/armazenamento';
import { AppError, conflito, naoEncontrado } from '../lib/erros';
import { lerLogo, receberImagem, removerArquivos, salvarImagem } from '../lib/imagens';
import { cabecalhosPdf, limitePdf, pdfRelatorio } from '../lib/pdf';
import { empresaDto, orcamentoDto, relatorioDto } from '../lib/serializar';
import { buscarCompleto, buscarEmpresa } from './orcamentos';

type P = { Params: { id: string } };
type PFoto = { Params: { id: string; fotoId: string } };

/**
 * Relatório técnico de um orçamento (prefixo /orcamentos/:id/relatorio).
 * Pode ser editado em qualquer status: costuma ser preenchido durante ou depois do serviço.
 */
export async function rotasRelatorio(app: FastifyInstance) {
  app.addHook('preHandler', app.autenticar);

  const exigirOrcamento = async (id: string, empresaId: string) => {
    const [o] = await db.select({ id: orcamentos.id }).from(orcamentos).where(and(eq(orcamentos.id, id), eq(orcamentos.empresaId, empresaId)));
    if (!o) throw naoEncontrado('Orçamento');
    return o.id;
  };

  const buscarRelatorio = (orcamentoId: string) =>
    db.query.relatoriosTecnicos.findFirst({
      where: eq(relatoriosTecnicos.orcamentoId, orcamentoId),
      with: { fotos: { orderBy: [asc(relatorioFotos.ordem), asc(relatorioFotos.criadoEm)] } },
    });
  const carregar = async (orcamentoId: string) => relatorioDto(orcamentoId, await buscarRelatorio(orcamentoId));

  const buscarFoto = async (orcamentoId: string, fotoId: string) => {
    const [f] = await db
      .select({ id: relatorioFotos.id, chave: relatorioFotos.chave })
      .from(relatorioFotos)
      .innerJoin(relatoriosTecnicos, eq(relatorioFotos.relatorioId, relatoriosTecnicos.id))
      .where(and(eq(relatorioFotos.id, fotoId), eq(relatoriosTecnicos.orcamentoId, orcamentoId)));
    if (!f) throw naoEncontrado('Foto');
    return f;
  };

  /** Cria o relatório se ainda não existir e trava a linha até o fim da transação. */
  const travarRelatorio = async (tx: Tx, orcamentoId: string) => {
    const [r] = await tx
      .insert(relatoriosTecnicos)
      .values({ orcamentoId })
      .onConflictDoUpdate({ target: relatoriosTecnicos.orcamentoId, set: { orcamentoId } })
      .returning({ id: relatoriosTecnicos.id });
    return r!.id;
  };

  app.get<P>('/', async (req) => carregar(await exigirOrcamento(req.params.id, req.usuario.empresaId)));

  app.get<P>('/pdf', limitePdf, async (req, reply) => {
    const { empresaId } = req.usuario;
    const o = orcamentoDto(await buscarCompleto(db, req.params.id, empresaId));
    const empresa = await buscarEmpresa(empresaId);
    const relatorio = await buscarRelatorio(o.id);
    const fotos = (relatorio?.fotos ?? []).map(({ chave, legenda }) => ({
      legenda,
      // Uma foto que falhe interrompe a geração: melhor avisar do que entregar um relatório incompleto
      ler: async () => {
        const arquivo = await armazenamento.ler(chave);
        if (!arquivo) throw conflito('Uma das fotos do relatório não foi encontrada. Exclua essa foto, envie de novo e gere o PDF outra vez.');
        return arquivo.dados;
      },
    }));
    const pdf = await pdfRelatorio(o, empresaDto(empresa), await lerLogo(empresa.logoChave), relatorio?.descricao ?? '', fotos);
    return reply.headers(cabecalhosPdf('relatorio', o.numero)).send(pdf);
  });

  app.put<P>('/', async (req) => {
    const { descricao } = relatorioSchema.parse(req.body);
    const orcamentoId = await exigirOrcamento(req.params.id, req.usuario.empresaId);
    await db
      .insert(relatoriosTecnicos)
      .values({ orcamentoId, descricao })
      .onConflictDoUpdate({ target: relatoriosTecnicos.orcamentoId, set: { descricao } });
    return carregar(orcamentoId);
  });

  /** Envio de uma foto (multipart, campo "arquivo"). PNG, JPG ou WEBP, até 5 MB. */
  app.post<P>('/fotos', async (req, reply) => {
    const { empresaId } = req.usuario;
    const orcamentoId = await exigirOrcamento(req.params.id, empresaId);
    const chave = await salvarImagem(empresaId, 'relatorio', await receberImagem(req, FOTO_MAX_BYTES));
    try {
      await db.transaction(async (tx) => {
        const relatorioId = await travarRelatorio(tx, orcamentoId);
        const [atual] = await tx
          .select({ n: sql<number>`count(*)::int`, proxima: sql<number>`coalesce(max(${relatorioFotos.ordem}) + 1, 0)::int` })
          .from(relatorioFotos)
          .where(eq(relatorioFotos.relatorioId, relatorioId));
        if (atual!.n >= RELATORIO_MAX_FOTOS) throw conflito(`O relatório aceita até ${RELATORIO_MAX_FOTOS} fotos`);
        await tx.insert(relatorioFotos).values({ relatorioId, chave, ordem: atual!.proxima });
      });
    } catch (err) {
      await removerArquivos(req.log, chave);
      throw err;
    }
    return reply.status(201).send(await carregar(orcamentoId));
  });

  /** Reordena: recebe os ids de todas as fotos, na ordem desejada. */
  app.put<P>('/fotos/ordem', async (req) => {
    const { ids } = relatorioOrdemSchema.parse(req.body);
    const orcamentoId = await exigirOrcamento(req.params.id, req.usuario.empresaId);
    await db.transaction(async (tx) => {
      const relatorioId = await travarRelatorio(tx, orcamentoId);
      const fotos = await tx.select({ id: relatorioFotos.id }).from(relatorioFotos).where(eq(relatorioFotos.relatorioId, relatorioId));
      const enviados = new Set(ids);
      if (enviados.size !== ids.length || fotos.length !== ids.length || !fotos.every((f) => enviados.has(f.id))) {
        throw new AppError(409, 'As fotos do relatório mudaram. Recarregue a página e tente de novo.');
      }
      for (const [ordem, id] of ids.entries()) await tx.update(relatorioFotos).set({ ordem }).where(eq(relatorioFotos.id, id));
    });
    return carregar(orcamentoId);
  });

  app.patch<PFoto>('/fotos/:fotoId', async (req) => {
    const { legenda } = relatorioFotoSchema.parse(req.body);
    const orcamentoId = await exigirOrcamento(req.params.id, req.usuario.empresaId);
    const foto = await buscarFoto(orcamentoId, req.params.fotoId);
    await db.update(relatorioFotos).set({ legenda }).where(eq(relatorioFotos.id, foto.id));
    return carregar(orcamentoId);
  });

  app.delete<PFoto>('/fotos/:fotoId', async (req, reply) => {
    const orcamentoId = await exigirOrcamento(req.params.id, req.usuario.empresaId);
    const foto = await buscarFoto(orcamentoId, req.params.fotoId);
    await db.delete(relatorioFotos).where(eq(relatorioFotos.id, foto.id));
    await removerArquivos(req.log, foto.chave);
    return reply.status(204).send();
  });

  /** A imagem em si. Exige login porque pode mostrar o local ou o equipamento do cliente. */
  app.get<PFoto>('/fotos/:fotoId/arquivo', async (req, reply) => {
    const orcamentoId = await exigirOrcamento(req.params.id, req.usuario.empresaId);
    const foto = await buscarFoto(orcamentoId, req.params.fotoId);
    const arquivo = await armazenamento.ler(foto.chave);
    if (!arquivo) throw naoEncontrado('Arquivo');
    return reply
      .header('Content-Type', arquivo.tipo)
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .send(arquivo.dados);
  });
}
