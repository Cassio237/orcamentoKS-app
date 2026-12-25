import type { Cliente, Empresa, ItemEstoque, Orcamento, OrcamentoResumo, RelatorioTecnico, Servico, Usuario } from '@orcamentoks/shared';
import type { clientes, empresas, itensEstoque, orcamentoItens, orcamentoPecas, orcamentos, relatorioFotos, relatoriosTecnicos, servicoEstoque, usuarios } from '../db/schema';

type Sel<T extends { $inferSelect: unknown }> = T['$inferSelect'];

export const arred3 = (n: number) => Math.round(n * 1000) / 1000;

export const usuarioDto = (u: Sel<typeof usuarios>): Usuario => ({
  id: u.id,
  nome: u.nome,
  email: u.email,
  papel: u.papel,
  emailVerificado: !!u.emailVerificadoEm,
  criadoEm: u.criadoEm.toISOString(),
});

export const empresaDto = (e: Sel<typeof empresas>): Empresa => ({
  id: e.id,
  nome: e.nome,
  cpfCnpj: e.cpfCnpj,
  endereco: e.endereco,
  telefone: e.telefone,
  email: e.email,
  responsavel: e.responsavel,
  logo: e.logoChave ? `/arquivos/${e.logoChave}` : null,
  validadePadraoDias: e.validadePadraoDias,
  observacoesPadrao: e.observacoesPadrao,
  permitirSemEstoque: e.permitirSemEstoque,
  corDestaque: e.corDestaque,
  corAdicionais: e.corAdicionais,
});

export const clienteDto = (c: Sel<typeof clientes>): Cliente => ({
  id: c.id,
  cpfCnpj: c.cpfCnpj,
  razaoSocial: c.razaoSocial,
  endereco: c.endereco,
  telefone: c.telefone,
  email: c.email,
  criadoEm: c.criadoEm.toISOString(),
});

export const itemEstoqueDto = (i: Sel<typeof itensEstoque>): ItemEstoque => ({
  id: i.id,
  nome: i.nome,
  codigo: i.codigo,
  codigoExterno: i.codigoExterno,
  informacoes: i.informacoes,
  foto: i.fotoChave ? `/arquivos/${i.fotoChave}` : null,
  unidade: i.unidade,
  precoUnitario: i.precoUnitario,
  quantidadeEstoque: i.quantidadeEstoque,
  quantidadeReservada: i.quantidadeReservada,
  quantidadeDisponivel: arred3(i.quantidadeEstoque - i.quantidadeReservada),
});

export const servicoDto = (s: Sel<typeof servicoEstoque>): Servico => ({
  id: s.id,
  nome: s.nome,
  codigo: s.codigo,
  codigoExterno: s.codigoExterno,
  precoBase: s.precoBase,
});

export type RelatorioCompleto = Sel<typeof relatoriosTecnicos> & { fotos: Sel<typeof relatorioFotos>[] };

export const relatorioDto = (orcamentoId: string, r: RelatorioCompleto | undefined): RelatorioTecnico => ({
  descricao: r?.descricao ?? '',
  fotos: (r?.fotos ?? []).map((f) => ({
    id: f.id,
    legenda: f.legenda,
    arquivo: `/orcamentos/${orcamentoId}/relatorio/fotos/${f.id}/arquivo`,
  })),
  atualizadoEm: r?.atualizadoEm.toISOString() ?? null,
});

export const orcamentoResumoDto = (o: Sel<typeof orcamentos>): OrcamentoResumo => ({
  id: o.id,
  numero: o.numero,
  data: o.data,
  status: o.status,
  clienteRazaoSocial: o.clienteRazaoSocial,
  clienteCpfCnpj: o.clienteCpfCnpj,
  total: o.total,
  atualizadoEm: o.atualizadoEm.toISOString(),
});

export type OrcamentoCompleto = Sel<typeof orcamentos> & {
  itens: (Sel<typeof orcamentoItens> & { pecas: Sel<typeof orcamentoPecas>[] })[];
  criadoPor: { nome: string } | null;
};

export const orcamentoDto = (o: OrcamentoCompleto): Orcamento => ({
  ...orcamentoResumoDto(o),
  validade: o.validade,
  clienteId: o.clienteId,
  cliente: {
    cpfCnpj: o.clienteCpfCnpj,
    razaoSocial: o.clienteRazaoSocial,
    endereco: o.clienteEndereco,
    telefone: o.clienteTelefone,
    email: o.clienteEmail,
  },
  codigoCliente: o.codigoCliente,
  itens: o.itens.map((i) => ({
    id: i.id,
    servicoId: i.servicoId,
    codigo: i.codigo,
    codigoExterno: i.codigoExterno,
    descricao: i.descricao,
    valorUnitario: i.valorUnitario,
    quantidade: i.quantidade,
    valorTotal: i.valorTotal,
    pecas: i.pecas.map((p) => ({
      id: p.id,
      nome: p.nome,
      itemEstoqueId: p.itemEstoqueId,
      codigo: p.codigo,
      codigoExterno: p.codigoExterno,
      valorUnitario: p.valorUnitario,
      quantidade: p.quantidade,
      valorTotal: p.valorTotal,
    })),
  })),
  subtotal: o.subtotal,
  desconto: o.desconto,
  descontoValor: o.descontoValor,
  descontoTipo: o.descontoTipo,
  formaPagamento: o.formaPagamento,
  observacoes: o.observacoes,
  criadoPor: o.criadoPor?.nome ?? null,
  criadoEm: o.criadoEm.toISOString(),
});
