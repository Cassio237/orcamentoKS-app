import { and, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { itensEstoque, movimentacoesEstoque, orcamentoItens, orcamentoPecas } from '../db/schema';
import { conflito } from './erros';
import { arred3 } from './serializar';

type Acao = 'RESERVA' | 'LIBERACAO' | 'BAIXA';

/** Soma as quantidades de peças vinculadas ao estoque, agrupando por item. */
async function quantidadesPorItem(tx: Tx, orcamentoId: string) {
  const linhas = await tx
    .select({ itemEstoqueId: orcamentoPecas.itemEstoqueId, quantidade: sql<string>`sum(${orcamentoPecas.quantidade})` })
    .from(orcamentoPecas)
    .innerJoin(orcamentoItens, eq(orcamentoPecas.itemId, orcamentoItens.id))
    .where(and(eq(orcamentoItens.orcamentoId, orcamentoId), isNotNull(orcamentoPecas.itemEstoqueId)))
    .groupBy(orcamentoPecas.itemEstoqueId);
  return linhas.map((l) => ({ itemEstoqueId: l.itemEstoqueId!, quantidade: Number(l.quantidade) }));
}

/**
 * RESERVA: orçamento aprovado -> reserva as peças (falha se não houver disponível).
 * LIBERACAO: orçamento saiu de "aprovado" -> devolve a reserva.
 * BAIXA: orçamento concluído -> tira do estoque e da reserva.
 */
export async function movimentarEstoqueDoOrcamento(tx: Tx, empresaId: string, orcamentoId: string, acao: Acao) {
  const linhas = await quantidadesPorItem(tx, orcamentoId);
  if (!linhas.length) return;

  // Trava as linhas de estoque envolvidas até o fim da transação (evita duas aprovações simultâneas)
  const itens = await tx
    .select()
    .from(itensEstoque)
    .where(and(eq(itensEstoque.empresaId, empresaId), inArray(itensEstoque.id, linhas.map((l) => l.itemEstoqueId))))
    .for('update');
  const porId = new Map(itens.map((i) => [i.id, i]));

  for (const { itemEstoqueId, quantidade: q } of linhas) {
    const item = porId.get(itemEstoqueId);
    if (!item || q <= 0) continue; // item removido do estoque depois do orçamento

    if (acao === 'RESERVA') {
      const disponivel = arred3(item.quantidadeEstoque - item.quantidadeReservada);
      if (disponivel < q) {
        throw conflito(`Estoque insuficiente para "${item.nome}": necessário ${q}, disponível ${disponivel}`);
      }
      await tx
        .update(itensEstoque)
        .set({ quantidadeReservada: sql`${itensEstoque.quantidadeReservada} + ${q}` })
        .where(and(eq(itensEstoque.id, item.id), gte(sql`${itensEstoque.quantidadeEstoque} - ${itensEstoque.quantidadeReservada}`, q)));
    } else if (acao === 'LIBERACAO') {
      await tx
        .update(itensEstoque)
        .set({ quantidadeReservada: sql`GREATEST(${itensEstoque.quantidadeReservada} - ${q}, 0)` })
        .where(eq(itensEstoque.id, item.id));
    } else {
      await tx
        .update(itensEstoque)
        .set({
          quantidadeReservada: sql`GREATEST(${itensEstoque.quantidadeReservada} - ${q}, 0)`,
          quantidadeEstoque: sql`${itensEstoque.quantidadeEstoque} - ${q}`,
        })
        .where(eq(itensEstoque.id, item.id));
    }

    await tx.insert(movimentacoesEstoque).values({
      empresaId,
      itemEstoqueId,
      orcamentoId,
      tipo: acao,
      quantidade: acao === 'BAIXA' ? -q : q,
    });
  }
}
