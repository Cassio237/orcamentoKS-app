import { and, eq, sql } from 'drizzle-orm';
import { itemEstoqueSchema, servicoSchema, type ResultadoImportacao } from '@orcamentoks/shared';
import { db } from '../db';
import { empresas, itensEstoque, movimentacoesEstoque, servicoEstoque } from '../db/schema';
import { gerarCodigos } from './codigos';
import { permiteSemEstoque } from './estoque';
import type { LinhaPlanilha, Planilha } from './planilha';
import { arred3 } from './serializar';

const TIPOS = {
  peca: { tabela: itensEstoque, preco: itensEstoque.precoUnitario },
  servico: { tabela: servicoEstoque, preco: servicoEstoque.precoBase },
} as const;
const validar = {
  peca: (l: LinhaPlanilha) => itemEstoqueSchema.pick({ nome: true, codigoExterno: true, precoUnitario: true, quantidadeEstoque: true }).safeParse({ nome: l.descricao, codigoExterno: l.codigo, precoUnitario: l.preco, quantidadeEstoque: l.quantidade ?? 0 }),
  servico: (l: LinhaPlanilha) => servicoSchema.pick({ nome: true, codigoExterno: true, precoBase: true }).safeParse({ nome: l.descricao, codigoExterno: l.codigo, precoBase: l.preco }),
};
const NOME_CAMPO: Record<string, string> = { nome: 'descrição', codigoExterno: 'código', quantidadeEstoque: 'quantidade' };
const LOTE = 500;
const lotes = <T>(lista: T[]) => Array.from({ length: Math.ceil(lista.length / LOTE) }, (_, i) => lista.slice(i * LOTE, (i + 1) * LOTE));

/** O que identifica um cadastro na planilha: o código externo ou, sem ele, a descrição. */
const chave = (codigo: string, nome: string) => (codigo ? `c:${codigo.toLowerCase()}` : `n:${nome.toLowerCase()}`);

/**
 * Cadastra as linhas novas e atualiza descrição e preço das que já existem.
 * Em peças, a quantidade da planilha é o saldo em estoque: a diferença entra no histórico como ajuste. Célula vazia não muda o saldo.
 * Linhas com problema ficam de fora e voltam em `erros`. Com `simulacao`, só confere.
 */
export async function importar(tipo: keyof typeof TIPOS, empresaId: string, { linhas, temQuantidade }: Planilha, simulacao: boolean): Promise<ResultadoImportacao> {
  const { tabela, preco } = TIPOS[tipo];
  return db.transaction(async (tx) => {
    // Uma importação por vez em cada empresa: duas juntas cadastrariam tudo em dobro
    if (!simulacao) await tx.select({ id: empresas.id }).from(empresas).where(eq(empresas.id, empresaId)).for('update');
    const usaQuantidade = tipo === 'peca' && temQuantidade;
    const minimoReservado = usaQuantidade && !(await permiteSemEstoque(tx, empresaId));
    const consulta = tx
      .select({
        id: tabela.id,
        nome: tabela.nome,
        codigo: tabela.codigoExterno,
        preco,
        quantidade: tipo === 'peca' ? itensEstoque.quantidadeEstoque : sql<number>`0`,
        reservada: tipo === 'peca' ? itensEstoque.quantidadeReservada : sql<number>`0`,
      })
      .from(tabela)
      .where(eq(tabela.empresaId, empresaId))
      .orderBy(tabela.id);
    // Trava os itens: uma baixa no meio da importação deixaria o saldo errado
    const existentes = await (usaQuantidade && !simulacao ? consulta.for('update') : consulta);
    const porChave = new Map<string, typeof existentes>();
    for (const e of existentes) {
      const k = chave(e.codigo, e.nome);
      porChave.set(k, [...(porChave.get(k) ?? []), e]);
    }

    const erros: ResultadoImportacao['erros'] = [];
    const vistas = new Map<string, number>();
    const novos: { nome: string; codigoExterno: string; preco: number; quantidade: number }[] = [];
    const mudancas: { id: string; nome: string; preco: number; delta: number }[] = [];
    let iguais = 0;
    for (const l of linhas) {
      const recusar = (mensagem: string) => erros.push({ linha: l.linha, mensagem });
      if (!l.descricao) { recusar('Sem descrição'); continue; }
      if (l.preco === null) { recusar('Preço vazio ou inválido'); continue; }
      if (usaQuantidade && l.quantidade === null) { recusar('Quantidade inválida'); continue; }
      // O Excel troca códigos longos por 7,89E+12 ao salvar em CSV: o número original se perdeu
      if (/^\d([.,]\d+)?E\+\d+$/i.test(l.codigo)) { recusar(`Código "${l.codigo}" abreviado pelo Excel. Formate a coluna como texto ou número sem casas decimais.`); continue; }
      const r = validar[tipo](usaQuantidade ? l : { ...l, quantidade: undefined });
      if (!r.success) {
        const { path, code, message } = r.error.issues[0]!;
        const campo = NOME_CAMPO[String(path[0])] ?? 'preço';
        recusar(code === 'too_big' ? `O campo ${campo} passa do limite` : `${campo}: ${message}`);
        continue;
      }
      const k = chave(l.codigo, l.descricao);
      const repetida = vistas.get(k);
      if (repetida) { recusar(`${l.codigo ? 'Código repetido' : 'Descrição repetida'}: já está na linha ${repetida}`); continue; }
      vistas.set(k, l.linha);
      const iguaisNoBanco = porChave.get(k) ?? [];
      const atual = iguaisNoBanco[0];
      if (iguaisNoBanco.length > 1) recusar(`Há ${iguaisNoBanco.length} cadastros com ${l.codigo ? 'este código externo' : 'esta descrição'}. Corrija antes de importar.`);
      else if (!atual) novos.push({ nome: l.descricao, codigoExterno: l.codigo, preco: l.preco, quantidade: (usaQuantidade && l.quantidade) || 0 });
      else {
        const delta = usaQuantidade && l.quantidade != null ? arred3(l.quantidade - atual.quantidade) : 0;
        if (minimoReservado && delta < 0 && atual.quantidade + delta < atual.reservada) recusar(`A quantidade não pode ficar abaixo do reservado (${atual.reservada})`);
        else if (atual.nome === l.descricao && atual.preco === l.preco && !delta) iguais++;
        else mudancas.push({ id: atual.id, nome: l.descricao, preco: l.preco, delta });
      }
    }

    if (!simulacao) {
      const codigos = await gerarCodigos(tx, empresaId, tipo, novos.length);
      const completos = novos.map((n, i) => ({ ...n, id: crypto.randomUUID() as string, codigo: codigos[i]!, empresaId }));
      for (const lote of lotes(completos)) {
        if (tipo === 'peca') await tx.insert(itensEstoque).values(lote.map(({ preco: precoUnitario, quantidade: quantidadeEstoque, ...n }) => ({ ...n, precoUnitario, quantidadeEstoque })));
        else await tx.insert(servicoEstoque).values(lote.map(({ preco: precoBase, quantidade: _, ...n }) => ({ ...n, precoBase })));
      }
      for (const lote of lotes(mudancas)) {
        await tx.execute(sql`
          update ${tabela} t set nome = d.nome, ${sql.identifier(preco.name)} = d.preco, atualizado_em = now()${tipo === 'peca' ? sql`, quantidade_estoque = t.quantidade_estoque + d.delta` : sql``}
          from jsonb_to_recordset(${JSON.stringify(lote)}::jsonb) as d(id uuid, nome text, preco numeric, delta numeric)
          where t.id = d.id and t.empresa_id = ${empresaId}`);
      }
      const movimentos = [
        ...completos.map((n) => ({ itemEstoqueId: n.id, quantidade: n.quantidade, motivo: 'Cadastro por planilha' })),
        ...mudancas.map((m) => ({ itemEstoqueId: m.id, quantidade: m.delta, motivo: 'Importação de planilha' })),
      ].filter((m) => m.quantidade);
      for (const lote of lotes(movimentos)) await tx.insert(movimentacoesEstoque).values(lote.map((m) => ({ ...m, empresaId, tipo: 'AJUSTE' as const })));
    }
    return { simulacao, criados: novos.length, atualizados: mudancas.length, iguais, temQuantidade: usaQuantidade, quantidadesAlteradas: mudancas.filter((m) => m.delta).length, totalErros: erros.length, erros: erros.slice(0, 100) };
  });
}
