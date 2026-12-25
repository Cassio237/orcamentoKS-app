import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../db';
import { empresas, itensEstoque, servicoEstoque } from '../db/schema';

const TIPOS = {
  peca: { prefixo: 'PC', contador: 'proximoCodigoPeca', tabela: itensEstoque },
  servico: { prefixo: 'SV', contador: 'proximoCodigoServico', tabela: servicoEstoque },
} as const;

/** Gera códigos internos livres da empresa (PC-0001, SV-0001), pulando os que alguém já digitou à mão. */
export async function gerarCodigos(tx: Tx, empresaId: string, tipo: keyof typeof TIPOS, quantos: number): Promise<string[]> {
  const { prefixo, contador, tabela } = TIPOS[tipo];
  const livres: string[] = [];
  while (livres.length < quantos) {
    const faltam = quantos - livres.length;
    const [e] = await tx
      .update(empresas)
      .set({ [contador]: sql`${empresas[contador]} + ${faltam}` })
      .where(eq(empresas.id, empresaId))
      .returning({ proximo: empresas[contador] });
    const codigos = Array.from({ length: faltam }, (_, i) => `${prefixo}-${String(e!.proximo - faltam + i).padStart(4, '0')}`);
    const usados = await tx.select({ codigo: tabela.codigo }).from(tabela).where(and(eq(tabela.empresaId, empresaId), inArray(tabela.codigo, codigos)));
    const ocupados = new Set(usados.map((u) => u.codigo));
    livres.push(...codigos.filter((c) => !ocupados.has(c)));
  }
  return livres;
}

export const gerarCodigo = async (tx: Tx, empresaId: string, tipo: keyof typeof TIPOS) => (await gerarCodigos(tx, empresaId, tipo, 1))[0]!;
