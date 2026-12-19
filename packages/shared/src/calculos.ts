/**
 * Cálculos de orçamento. Todo valor monetário é calculado em centavos (inteiros)
 * para evitar erros de ponto flutuante, e devolvido em reais com 2 casas.
 */

export type DescontoTipo = 'PERCENTUAL' | 'VALOR';

export interface LinhaCalculo {
  valorUnitario: number;
  quantidade: number;
}

export interface ItemCalculo extends LinhaCalculo {
  pecas: LinhaCalculo[];
}

const paraCentavos = (reais: number) => Math.round((Number(reais) || 0) * 100);
const paraReais = (centavos: number) => Math.round(centavos) / 100;

export function totalLinha({ valorUnitario, quantidade }: LinhaCalculo): number {
  return paraReais(Math.round(paraCentavos(valorUnitario) * (Number(quantidade) || 0)));
}

export function totalItem(item: ItemCalculo): number {
  const centavos =
    paraCentavos(totalLinha(item)) + item.pecas.reduce((acc, p) => acc + paraCentavos(totalLinha(p)), 0);
  return paraReais(centavos);
}

export function calcularOrcamento(itens: ItemCalculo[], descontoValor: number, descontoTipo: DescontoTipo) {
  const subtotalCent = itens.reduce((acc, i) => acc + paraCentavos(totalItem(i)), 0);
  const desconto = Math.max(0, Number(descontoValor) || 0);
  let descontoCent =
    descontoTipo === 'PERCENTUAL' ? Math.round((subtotalCent * Math.min(desconto, 100)) / 100) : paraCentavos(desconto);
  descontoCent = Math.min(descontoCent, subtotalCent);
  return {
    subtotal: paraReais(subtotalCent),
    desconto: paraReais(descontoCent),
    total: paraReais(subtotalCent - descontoCent),
  };
}

const formatador = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatarMoeda = (valor: number) => formatador.format(Number(valor) || 0);
