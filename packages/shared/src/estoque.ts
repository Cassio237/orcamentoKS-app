import type { StatusOrcamento } from './status';
import type { FaltaEstoque } from './tipos';

const qtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });

/** "Rolamento 6204: precisa de 4 UN, disponível 1". */
export const textoFalta = (f: FaltaEstoque) => `${f.nome}: precisa de ${qtd(f.necessario)} ${f.unidade}, disponível ${qtd(f.disponivel)}`;

/** O que acontece com o orçamento que usa mais peças do que o disponível. */
export const orientacaoFalta = (status: StatusOrcamento, permitirSemEstoque: boolean) => {
  if (status === 'APROVADO') return 'Reponha as peças antes de concluir. Se concluir assim, o estoque ficará negativo.';
  if (permitirSemEstoque) return 'Você pode aprovar mesmo assim. O disponível ficará negativo até a reposição.';
  return 'A aprovação está bloqueada: reponha o estoque ou permita a aprovação sem estoque nas configurações da empresa.';
};
