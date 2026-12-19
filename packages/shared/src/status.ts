export const STATUS_ORCAMENTO = ['RASCUNHO', 'ENVIADO', 'APROVADO', 'RECUSADO', 'CONCLUIDO'] as const;
export type StatusOrcamento = (typeof STATUS_ORCAMENTO)[number];

export const STATUS_LABEL: Record<StatusOrcamento, string> = {
  RASCUNHO: 'Rascunho',
  ENVIADO: 'Enviado',
  APROVADO: 'Aprovado',
  RECUSADO: 'Recusado',
  CONCLUIDO: 'Concluído',
};

/** Transições permitidas. Aprovar reserva estoque; concluir dá baixa; sair de APROVADO libera a reserva. */
export const TRANSICOES: Record<StatusOrcamento, StatusOrcamento[]> = {
  RASCUNHO: ['ENVIADO', 'APROVADO', 'RECUSADO'],
  ENVIADO: ['RASCUNHO', 'APROVADO', 'RECUSADO'],
  APROVADO: ['ENVIADO', 'CONCLUIDO', 'RECUSADO'],
  RECUSADO: ['RASCUNHO', 'ENVIADO'],
  CONCLUIDO: [],
};

/** Orçamentos nesses status não podem ter itens/valores editados. */
export const STATUS_BLOQUEADOS: StatusOrcamento[] = ['APROVADO', 'CONCLUIDO'];

export const PAPEIS = ['ADMIN', 'MEMBRO'] as const;
export type Papel = (typeof PAPEIS)[number];
