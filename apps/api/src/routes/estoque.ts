import type { FastifyInstance } from 'fastify';
import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { FOTO_MAX_BYTES, ajusteEstoqueSchema, estoqueListaQuerySchema, itemEstoqueSchema } from '@orcamentoks/shared';
import { db } from '../db';
import { itensEstoque, movimentacoesEstoque, orcamentos } from '../db/schema';
import { gerarCodigo } from '../lib/codigos';
import { AppError, codigoObrigatorio, conflito, naoEncontrado } from '../lib/erros';
import { permiteSemEstoque } from '../lib/estoque';
import { receberImagem, removerArquivos, salvarImagem } from '../lib/imagens';
import { itemEstoqueDto } from '../lib/serializar';
import { importar } from '../lib/importar';
import { limitePlanilha, receberPlanilha } from '../lib/planilha';
import { escaparLike } from '../lib/util';

export async function rotasEstoque(app: FastifyInstance) {
  app.addHook('preHandler', app.autenticar);

  const doTenant = (id: string, empresaId: string) => and(eq(itensEstoque.id, id), eq(itensEstoque.empresaId, empresaId));
  const buscarItem = async (id: string, empresaId: string) => {
    const [i] = await db.select().from(itensEstoque).where(doTenant(id, empresaId));
    if (!i) throw naoEncontrado('Item de estoque');
    return i;
  };

  app.get('/', async (req) => {
    const q = estoqueListaQuerySchema.parse(req.query);
    const filtros: SQL[] = [eq(itensEstoque.empresaId, req.usuario.empresaId)];
    if (q.codigo) filtros.push(eq(itensEstoque.codigo, q.codigo));
    if (q.busca) {
      const termo = `%${escaparLike(q.busca)}%`;
      filtros.push(or(ilike(itensEstoque.nome, termo), ilike(itensEstoque.codigo, termo), ilike(itensEstoque.codigoExterno, termo))!);
    }
    const where = and(...filtros);
    const [dados, total] = await Promise.all([
      db.select().from(itensEstoque).where(where).orderBy(asc(itensEstoque.nome)).limit(q.porPagina).offset((q.pagina - 1) * q.porPagina),
      db.$count(itensEstoque, where),
    ]);
    return { dados: dados.map(itemEstoqueDto), total, pagina: q.pagina, porPagina: q.porPagina };
  });

  app.get<{ Params: { id: string } }>('/:id', async (req) => itemEstoqueDto(await buscarItem(req.params.id, req.usuario.empresaId)));

  app.post('/', async (req, reply) => {
    const dados = itemEstoqueSchema.parse(req.body);
    const empresaId = req.usuario.empresaId;
    const item = await db.transaction(async (tx) => {
      const codigo = dados.codigo || (await gerarCodigo(tx, empresaId, 'peca'));
      const [i] = await tx.insert(itensEstoque).values({ ...dados, codigo, empresaId }).returning();
      if (dados.quantidadeEstoque > 0) {
        await tx.insert(movimentacoesEstoque).values({
          empresaId,
          itemEstoqueId: i!.id,
          tipo: 'AJUSTE',
          quantidade: dados.quantidadeEstoque,
          motivo: 'Cadastro inicial',
        });
      }
      return i!;
    });
    return reply.status(201).send(itemEstoqueDto(item));
  });

  /** Planilha CSV ou XLSX com código (externo), descrição e preço. Com ?simular=1, só confere. */
  app.post<{ Querystring: { simular?: string } }>('/importar', limitePlanilha, async (req) =>
    importar('peca', req.usuario.empresaId, await receberPlanilha(req), req.query.simular === '1'),
  );

  /** Edita dados cadastrais. A quantidade só muda por ajuste, para ficar registrada no histórico. */
  app.put<{ Params: { id: string } }>('/:id', async (req) => {
    const dados = itemEstoqueSchema.omit({ quantidadeEstoque: true }).parse(req.body);
    if (!dados.codigo) throw codigoObrigatorio();
    const [i] = await db.update(itensEstoque).set(dados).where(doTenant(req.params.id, req.usuario.empresaId)).returning();
    if (!i) throw naoEncontrado('Item de estoque');
    return itemEstoqueDto(i);
  });

  /** Envio da foto (multipart, campo "arquivo"). PNG, JPG ou WEBP, até 5 MB. */
  app.put<{ Params: { id: string } }>('/:id/foto', async (req) => {
    const { empresaId } = req.usuario;
    const atual = await buscarItem(req.params.id, empresaId);
    const chave = await salvarImagem(empresaId, 'produto', await receberImagem(req, FOTO_MAX_BYTES));
    const [i] = await db.update(itensEstoque).set({ fotoChave: chave }).where(doTenant(atual.id, empresaId)).returning();
    if (!i) {
      await removerArquivos(req.log, chave);
      throw naoEncontrado('Item de estoque');
    }
    await removerArquivos(req.log, atual.fotoChave);
    return itemEstoqueDto(i);
  });

  app.delete<{ Params: { id: string } }>('/:id/foto', async (req, reply) => {
    const atual = await buscarItem(req.params.id, req.usuario.empresaId);
    await db.update(itensEstoque).set({ fotoChave: null }).where(eq(itensEstoque.id, atual.id));
    await removerArquivos(req.log, atual.fotoChave);
    return reply.status(204).send();
  });

  app.post<{ Params: { id: string } }>('/:id/ajuste', async (req) => {
    const { delta, motivo } = ajusteEstoqueSchema.parse(req.body);
    const empresaId = req.usuario.empresaId;
    const atualizado = await db.transaction(async (tx) => {
      const [i] = await tx.select().from(itensEstoque).where(doTenant(req.params.id, empresaId)).for('update');
      if (!i) throw naoEncontrado('Item de estoque');
      // Entrada sempre pode: o estoque pode estar negativo, à espera de reposição
      if (delta < 0) {
        const minimo = (await permiteSemEstoque(tx, empresaId)) ? 0 : i.quantidadeReservada;
        if (i.quantidadeEstoque + delta < minimo) {
          throw new AppError(400, minimo ? `A quantidade não pode ficar abaixo do reservado (${minimo})` : 'A saída é maior que a quantidade em estoque');
        }
      }
      await tx.insert(movimentacoesEstoque).values({ empresaId, itemEstoqueId: i.id, tipo: 'AJUSTE', quantidade: delta, motivo });
      const [novo] = await tx
        .update(itensEstoque)
        .set({ quantidadeEstoque: sql`${itensEstoque.quantidadeEstoque} + ${delta}` })
        .where(eq(itensEstoque.id, i.id))
        .returning();
      return novo!;
    });
    return itemEstoqueDto(atualizado);
  });

  app.get<{ Params: { id: string } }>('/:id/movimentacoes', async (req) => {
    const i = await buscarItem(req.params.id, req.usuario.empresaId);
    const movs = await db
      .select({ mov: movimentacoesEstoque, orcamentoNumero: orcamentos.numero })
      .from(movimentacoesEstoque)
      .leftJoin(orcamentos, eq(movimentacoesEstoque.orcamentoId, orcamentos.id))
      .where(eq(movimentacoesEstoque.itemEstoqueId, i.id))
      .orderBy(desc(movimentacoesEstoque.criadoEm))
      .limit(100);
    return movs.map(({ mov, orcamentoNumero }) => ({
      id: mov.id,
      tipo: mov.tipo,
      quantidade: mov.quantidade,
      motivo: mov.motivo,
      criadoEm: mov.criadoEm.toISOString(),
      orcamento: mov.orcamentoId && orcamentoNumero !== null ? { id: mov.orcamentoId, numero: orcamentoNumero } : null,
    }));
  });

  app.delete<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const i = await buscarItem(req.params.id, req.usuario.empresaId);
    if (i.quantidadeReservada > 0) throw conflito('Este item tem quantidade reservada em orçamentos aprovados');
    await db.delete(itensEstoque).where(eq(itensEstoque.id, i.id));
    await removerArquivos(req.log, i.fotoChave);
    return reply.status(204).send();
  });
}
