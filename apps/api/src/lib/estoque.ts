import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { textoFalta, type FaltaEstoque, type StatusOrcamento } from '@orcamentoks/shared';
import type { db, Tx } from '../db';
import { empresas, itensEstoque, movimentacoesEstoque, orcamentoItens, orcamentoPecas } from '../db/schema';
import { conflito } from './erros';
import { arred3 } from './serializar';

type Acao = 'RESERVA' | 'LIBERACAO' | 'BAIXA';

/** Soma as quantidades de peças vinculadas ao estoque, agrupando por item. */
async function quantidadesPorItem(tx: Tx | typeof db, orcamentoId: string) {
  const linhas = await tx
    .select({ itemEstoqueId: orcamentoPecas.itemEstoqueId, quantidade: sql<string>`sum(${orcamentoPecas.quantidade})` })
    .from(orcamentoPecas)
    .innerJoin(orcamentoItens, eq(orcamentoPecas.itemId, orcamentoItens.id))
    .where(and(eq(orcamentoItens.orcamentoId, orcamentoId), isNotNull(orcamentoPecas.itemEstoqueId)))
    .groupBy(orcamentoPecas.itemEstoqueId);
  return linhas.map((l) => ({ itemEstoqueId: l.itemEstoqueId!, quantidade: Number(l.quantidade) }));
}

export async function permiteSemEstoque(tx: Tx | typeof db, empresaId: string) {
  const [e] = await tx.select({ permitir: empresas.permitirSemEstoque }).from(empresas).where(eq(empresas.id, empresaId));
  return e!.permitir;
}

/** Peças que o orçamento usa além do disponível. Se já foi aprovado, a reserva dele mesmo não conta como falta. */
export async function faltasDoOrcamento(tx: Tx | typeof db, empresaId: string, orcamentoId: string, status: StatusOrcamento): Promise<FaltaEstoque[]> {
  if (status === 'CONCLUIDO' || status === 'RECUSADO') return [];
  const necessario = new Map((await quantidadesPorItem(tx, orcamentoId)).map((l) => [l.itemEstoqueId, l.quantidade]));
  if (!necessario.size) return [];
  const itens = await tx
    .select()
    .from(itensEstoque)
    .where(and(eq(itensEstoque.empresaId, empresaId), inArray(itensEstoque.id, [...necessario.keys()])))
    .orderBy(asc(itensEstoque.nome));
  return itens
    .map((i) => {
      const q = necessario.get(i.id)!;
      const disponivel = arred3(i.quantidadeEstoque - i.quantidadeReservada + (status === 'APROVADO' ? q : 0));
      return { itemEstoqueId: i.id, nome: i.nome, unidade: i.unidade, necessario: q, disponivel };
    })
    .filter((f) => f.necessario > 0 && f.necessario > f.disponivel);
}

/**
 * RESERVA: orçamento aprovado -> reserva as peças. Sem disponível, só passa se a empresa permitir.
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

  if (acao === 'RESERVA' && !(await permiteSemEstoque(tx, empresaId))) {
    const faltas = await faltasDoOrcamento(tx, empresaId, orcamentoId, 'ENVIADO');
    if (faltas.length) throw conflito(`Estoque insuficiente. ${faltas.map(textoFalta).join('; ')}`);
  }

  for (const { itemEstoqueId, quantidade: q } of linhas) {
    const item = porId.get(itemEstoqueId);
    if (!item || q <= 0) continue; // item removido do estoque depois do orçamento

    if (acao === 'RESERVA') {
      await tx
        .update(itensEstoque)
        .set({ quantidadeReservada: sql`${itensEstoque.quantidadeReservada} + ${q}` })
        .where(eq(itensEstoque.id, item.id));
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
