import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const dinheiro = (nome: string) => numeric(nome, { precision: 12, scale: 2, mode: 'number' });
const qtd = (nome: string) => numeric(nome, { precision: 12, scale: 3, mode: 'number' });
const criadoEm = () => timestamp('criado_em', { withTimezone: true }).notNull().defaultNow();
const atualizadoEm = () =>
  timestamp('atualizado_em', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const papelEnum = pgEnum('papel', ['ADMIN', 'MEMBRO']);
export const statusOrcamentoEnum = pgEnum('status_orcamento', ['RASCUNHO', 'ENVIADO', 'APROVADO', 'RECUSADO', 'CONCLUIDO']);
export const descontoTipoEnum = pgEnum('desconto_tipo', ['PERCENTUAL', 'VALOR']);
export const tipoTokenEnum = pgEnum('tipo_token', ['REDEFINIR_SENHA', 'CONFIRMAR_EMAIL']);
export const tipoMovimentacaoEnum = pgEnum('tipo_movimentacao', ['AJUSTE', 'RESERVA', 'LIBERACAO', 'BAIXA']);

/** Cada empresa é um "inquilino" (tenant): todas as outras tabelas pertencem a uma empresa. */
export const empresas = pgTable('empresas', {
  id: uuid('id').primaryKey().defaultRandom(),
  nome: text('nome').notNull(),
  cpfCnpj: text('cpf_cnpj').notNull().default(''),
  endereco: text('endereco').notNull().default(''),
  telefone: text('telefone').notNull().default(''),
  email: text('email').notNull().default(''),
  responsavel: text('responsavel').notNull().default(''),
  /** Chave do arquivo da logo no armazenamento (disco ou S3). */
  logoChave: text('logo_chave'),
  validadePadraoDias: integer('validade_padrao_dias').notNull().default(15),
  observacoesPadrao: text('observacoes_padrao').notNull().default(''),
  /** Aprovar orçamentos com mais peças do que o disponível; o estoque pode ficar negativo. */
  permitirSemEstoque: boolean('permitir_sem_estoque').notNull().default(true),
  /** Cores do documento (tela e PDF): número e total; informações adicionais. O padrão repete CORES_PADRAO do shared. */
  corDestaque: text('cor_destaque').notNull().default('#2340a0'),
  corAdicionais: text('cor_adicionais').notNull().default('#b3261e'),
  proximoNumero: integer('proximo_numero').notNull().default(1000),
  /** Contadores dos códigos internos gerados automaticamente (PC-0001, SV-0001). */
  proximoCodigoPeca: integer('proximo_codigo_peca').notNull().default(1),
  proximoCodigoServico: integer('proximo_codigo_servico').notNull().default(1),
  criadoEm: criadoEm(),
  atualizadoEm: atualizadoEm(),
});

export const usuarios = pgTable(
  'usuarios',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    empresaId: uuid('empresa_id').notNull().references(() => empresas.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    email: text('email').notNull(),
    senhaHash: text('senha_hash').notNull(),
    papel: papelEnum('papel').notNull().default('MEMBRO'),
    ativo: boolean('ativo').notNull().default(true),
    emailVerificadoEm: timestamp('email_verificado_em', { withTimezone: true }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex('usuarios_email_uq').on(t.email), index('usuarios_empresa_idx').on(t.empresaId)],
);

export const clientes = pgTable(
  'clientes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    empresaId: uuid('empresa_id').notNull().references(() => empresas.id, { onDelete: 'cascade' }),
    cpfCnpj: text('cpf_cnpj').notNull(),
    razaoSocial: text('razao_social').notNull(),
    endereco: text('endereco').notNull().default(''),
    telefone: text('telefone').notNull().default(''),
    email: text('email').notNull().default(''),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    uniqueIndex('clientes_empresa_doc_uq').on(t.empresaId, t.cpfCnpj),
    index('clientes_empresa_nome_idx').on(t.empresaId, t.razaoSocial),
  ],
);

export const itensEstoque = pgTable(
  'itens_estoque',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    empresaId: uuid('empresa_id').notNull().references(() => empresas.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    /** Código interno, obrigatório: digitado ou gerado pela API (lib/codigos.ts). */
    codigo: text('codigo').notNull(),
    codigoExterno: text('codigo_externo').notNull().default(''),
    unidade: text('unidade').notNull().default('UN'),
    informacoes: text('informacoes').notNull().default(''),
    /** Chave do arquivo da foto no armazenamento (disco ou S3). */
    fotoChave: text('foto_chave'),
    precoUnitario: dinheiro('preco_unitario').notNull().default(0),
    quantidadeEstoque: qtd('quantidade_estoque').notNull().default(0),
    quantidadeReservada: qtd('quantidade_reservada').notNull().default(0),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    uniqueIndex('estoque_empresa_codigo_uq').on(t.empresaId, t.codigo),
    check('estoque_codigo_preenchido', sql`${t.codigo} <> ''`),
    index('estoque_empresa_nome_idx').on(t.empresaId, t.nome),
  ],
);

/** Catálogo de serviços da empresa (sem controle de quantidade). */
export const servicoEstoque = pgTable(
  'servico_estoque',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    empresaId: uuid('empresa_id').notNull().references(() => empresas.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    /** Código interno, obrigatório: digitado ou gerado pela API (lib/codigos.ts). */
    codigo: text('codigo').notNull(),
    codigoExterno: text('codigo_externo').notNull().default(''),
    precoBase: dinheiro('preco_base').notNull().default(0),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    uniqueIndex('servico_empresa_codigo_uq').on(t.empresaId, t.codigo),
    check('servico_codigo_preenchido', sql`${t.codigo} <> ''`),
    index('servico_empresa_nome_idx').on(t.empresaId, t.nome),
  ],
);

export const orcamentos = pgTable(
  'orcamentos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    empresaId: uuid('empresa_id').notNull().references(() => empresas.id, { onDelete: 'cascade' }),
    numero: integer('numero').notNull(),
    data: date('data').notNull(),
    validade: date('validade'),
    status: statusOrcamentoEnum('status').notNull().default('RASCUNHO'),
    clienteId: uuid('cliente_id').references(() => clientes.id, { onDelete: 'set null' }),
    // "Fotografia" dos dados do cliente no momento do orçamento
    clienteCpfCnpj: text('cliente_cpf_cnpj').notNull(),
    clienteRazaoSocial: text('cliente_razao_social').notNull(),
    clienteEndereco: text('cliente_endereco').notNull().default(''),
    clienteTelefone: text('cliente_telefone').notNull().default(''),
    clienteEmail: text('cliente_email').notNull().default(''),
    codigoCliente: text('codigo_cliente').notNull().default(''),
    descontoValor: dinheiro('desconto_valor').notNull().default(0),
    descontoTipo: descontoTipoEnum('desconto_tipo').notNull().default('PERCENTUAL'),
    subtotal: dinheiro('subtotal').notNull().default(0),
    desconto: dinheiro('desconto').notNull().default(0),
    total: dinheiro('total').notNull().default(0),
    formaPagamento: text('forma_pagamento').notNull().default(''),
    observacoes: text('observacoes').notNull().default(''),
    criadoPorId: uuid('criado_por_id').references(() => usuarios.id, { onDelete: 'set null' }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    uniqueIndex('orcamentos_empresa_numero_uq').on(t.empresaId, t.numero),
    index('orcamentos_empresa_status_idx').on(t.empresaId, t.status),
  ],
);

export const orcamentoItens = pgTable(
  'orcamento_itens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orcamentoId: uuid('orcamento_id').notNull().references(() => orcamentos.id, { onDelete: 'cascade' }),
    ordem: integer('ordem').notNull(),
    /** Serviço do catálogo que originou o item (opcional). Descrição e preço são copiados, não lidos do catálogo. */
    servicoId: uuid('servico_id').references(() => servicoEstoque.id, { onDelete: 'set null' }),
    // Códigos copiados do catálogo ao salvar; vazios se o serviço foi digitado à mão
    codigo: text('codigo').notNull().default(''),
    codigoExterno: text('codigo_externo').notNull().default(''),
    descricao: text('descricao').notNull(),
    valorUnitario: dinheiro('valor_unitario').notNull(),
    quantidade: qtd('quantidade').notNull(),
    valorTotal: dinheiro('valor_total').notNull(),
  },
  (t) => [index('orcamento_itens_orc_idx').on(t.orcamentoId)],
);

export const orcamentoPecas = pgTable(
  'orcamento_pecas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id').notNull().references(() => orcamentoItens.id, { onDelete: 'cascade' }),
    ordem: integer('ordem').notNull(),
    nome: text('nome').notNull(),
    itemEstoqueId: uuid('item_estoque_id').references(() => itensEstoque.id, { onDelete: 'set null' }),
    codigo: text('codigo').notNull().default(''),
    codigoExterno: text('codigo_externo').notNull().default(''),
    valorUnitario: dinheiro('valor_unitario').notNull(),
    quantidade: qtd('quantidade').notNull(),
    valorTotal: dinheiro('valor_total').notNull(),
  },
  (t) => [index('orcamento_pecas_item_idx').on(t.itemId)],
);

/** Relatório técnico do orçamento (no máximo um por orçamento). */
export const relatoriosTecnicos = pgTable(
  'relatorios_tecnicos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orcamentoId: uuid('orcamento_id').notNull().references(() => orcamentos.id, { onDelete: 'cascade' }),
    descricao: text('descricao').notNull().default(''),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex('relatorios_orcamento_uq').on(t.orcamentoId)], // 1 por orçamento
);

export const relatorioFotos = pgTable(
  'relatorio_fotos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    relatorioId: uuid('relatorio_id').notNull().references(() => relatoriosTecnicos.id, { onDelete: 'cascade' }),
    chave: text('chave').notNull(),
    legenda: text('legenda').notNull().default(''),
    ordem: integer('ordem').notNull().default(0),
    criadoEm: criadoEm(),
  },
  (t) => [index('relatorio_fotos_relatorio_idx').on(t.relatorioId)],
);

/** Histórico de tudo que mexe no estoque (auditoria). */
export const movimentacoesEstoque = pgTable(
  'movimentacoes_estoque',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    empresaId: uuid('empresa_id').notNull().references(() => empresas.id, { onDelete: 'cascade' }),
    itemEstoqueId: uuid('item_estoque_id').notNull().references(() => itensEstoque.id, { onDelete: 'cascade' }),
    orcamentoId: uuid('orcamento_id').references(() => orcamentos.id, { onDelete: 'set null' }),
    tipo: tipoMovimentacaoEnum('tipo').notNull(),
    quantidade: qtd('quantidade').notNull(),
    motivo: text('motivo').notNull().default(''),
    criadoEm: criadoEm(),
  },
  (t) => [index('mov_item_data_idx').on(t.itemEstoqueId, t.criadoEm)],
);

/**
 * Sessões de login (uma "família" por dispositivo). O token de renovação muda a cada uso;
 * cada troca cria uma linha nova na mesma família e marca a anterior como substituída.
 * Se um token já substituído for usado de novo (possível roubo), a família inteira é revogada.
 */
export const sessoes = pgTable(
  'sessoes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    usuarioId: uuid('usuario_id').notNull().references(() => usuarios.id, { onDelete: 'cascade' }),
    familia: uuid('familia').notNull(),
    tokenHash: text('token_hash').notNull(),
    dispositivo: text('dispositivo').notNull().default(''),
    ip: text('ip').notNull().default(''),
    criadoEm: criadoEm(),
    expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
    substituidaEm: timestamp('substituida_em', { withTimezone: true }),
    revogadaEm: timestamp('revogada_em', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('sessoes_token_uq').on(t.tokenHash),
    index('sessoes_familia_idx').on(t.familia),
    index('sessoes_usuario_idx').on(t.usuarioId),
  ],
);

/** Tokens de uso único enviados por e-mail (guardamos só o hash). */
export const tokensUsoUnico = pgTable(
  'tokens_uso_unico',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    usuarioId: uuid('usuario_id').notNull().references(() => usuarios.id, { onDelete: 'cascade' }),
    tipo: tipoTokenEnum('tipo').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
    usadoEm: timestamp('usado_em', { withTimezone: true }),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex('tokens_hash_uq').on(t.tokenHash), index('tokens_usuario_idx').on(t.usuarioId, t.tipo)],
);

// ---------- Relações (para consultas aninhadas com db.query) ----------
export const empresasRelations = relations(empresas, ({ many }) => ({ usuarios: many(usuarios) }));
export const usuariosRelations = relations(usuarios, ({ one }) => ({
  empresa: one(empresas, { fields: [usuarios.empresaId], references: [empresas.id] }),
}));
export const orcamentosRelations = relations(orcamentos, ({ many, one }) => ({
  itens: many(orcamentoItens),
  relatorio: one(relatoriosTecnicos),
  criadoPor: one(usuarios, { fields: [orcamentos.criadoPorId], references: [usuarios.id] }),
}));
export const relatoriosTecnicosRelations = relations(relatoriosTecnicos, ({ many, one }) => ({
  orcamento: one(orcamentos, { fields: [relatoriosTecnicos.orcamentoId], references: [orcamentos.id] }),
  fotos: many(relatorioFotos),
}));
export const relatorioFotosRelations = relations(relatorioFotos, ({ one }) => ({
  relatorio: one(relatoriosTecnicos, { fields: [relatorioFotos.relatorioId], references: [relatoriosTecnicos.id] }),
}));
export const orcamentoItensRelations = relations(orcamentoItens, ({ many, one }) => ({
  orcamento: one(orcamentos, { fields: [orcamentoItens.orcamentoId], references: [orcamentos.id] }),
  pecas: many(orcamentoPecas),
}));
export const orcamentoPecasRelations = relations(orcamentoPecas, ({ one }) => ({
  item: one(orcamentoItens, { fields: [orcamentoPecas.itemId], references: [orcamentoItens.id] }),
}));
export const movimentacoesRelations = relations(movimentacoesEstoque, ({ one }) => ({
  orcamento: one(orcamentos, { fields: [movimentacoesEstoque.orcamentoId], references: [orcamentos.id] }),
}));

export const _sql = sql; // reexporta para scripts
