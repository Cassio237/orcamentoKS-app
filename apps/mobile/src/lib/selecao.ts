import type { Cliente, ItemEstoque } from '@orcamentoks/shared';

/**
 * As telas de seleção (cliente, peça do estoque) abrem por cima do formulário.
 * Quem abre registra aqui o que fazer com o item escolhido.
 */
type Callbacks = { cliente?: (c: Cliente) => void; estoque?: (i: ItemEstoque) => void };
const atual: Callbacks = {};

export const selecao = {
  aoEscolherCliente: (fn: (c: Cliente) => void) => (atual.cliente = fn),
  aoEscolherEstoque: (fn: (i: ItemEstoque) => void) => (atual.estoque = fn),
  escolherCliente: (c: Cliente) => atual.cliente?.(c),
  escolherEstoque: (i: ItemEstoque) => atual.estoque?.(i),
};
