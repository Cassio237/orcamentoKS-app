import type { CoresDocumento } from './cores';
import type { StatusOrcamento, Papel } from './status';
import type { DescontoTipo } from './calculos';

/** Formatos que a API devolve (JSON). Datas em ISO string, dinheiro em number. */

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  emailVerificado: boolean;
  criadoEm: string;
}

export interface Empresa extends CoresDocumento {
  id: string;
  nome: string;
  cpfCnpj: string;
  endereco: string;
  telefone: string;
  email: string;
  responsavel: string;
  /** Caminho da logo relativo à URL da API (ex.: "/arquivos/empresas/.../logo.png"), ou null. */
  logo: string | null;
  validadePadraoDias: number;
  observacoesPadrao: string;
  /** Se falso, a API recusa aprovar orçamento que use mais peças do que o disponível. */
  permitirSemEstoque: boolean;
}

export interface Sessao {
  /** Token de acesso (curto). Vai no cabeçalho Authorization: Bearer. */
  token: string;
  /** Segundos até o token de acesso expirar. */
  expiraEm: number;
  /** Só para apps (cabeçalho X-Cliente: app). No site, vai em cookie httpOnly. */
  tokenRenovacao?: string;
  usuario: Usuario;
  empresa: Empresa;
}

export interface SessaoAtiva {
  id: string;
  dispositivo: string;
  ip: string;
  criadoEm: string;
  ultimoUsoEm: string;
  atual: boolean;
}

export interface Cliente {
  id: string;
  cpfCnpj: string;
  razaoSocial: string;
  endereco: string;
  telefone: string;
  email: string;
  criadoEm: string;
}

export interface ItemEstoque {
  id: string;
  nome: string;
  codigo: string;
  codigoExterno: string;
  informacoes: string;
  /** Caminho da foto relativo à URL da API, ou null. */
  foto: string | null;
  unidade: string;
  precoUnitario: number;
  quantidadeEstoque: number;
  quantidadeReservada: number;
  quantidadeDisponivel: number;
}

/** Peça de um orçamento em quantidade maior que a disponível no estoque. */
export interface FaltaEstoque {
  itemEstoqueId: string;
  nome: string;
  unidade: string;
  necessario: number;
  disponivel: number;
}

export interface FaltasOrcamento {
  permitirSemEstoque: boolean;
  itens: FaltaEstoque[];
}

export interface Servico {
  id: string;
  nome: string;
  codigo: string;
  codigoExterno: string;
  precoBase: number;
}

export interface Peca {
  id: string;
  nome: string;
  itemEstoqueId: string | null;
  /** Código interno: copiado do estoque ou digitado. Se existir no estoque, a API vincula a peça ao produto. */
  codigo: string;
  codigoExterno: string;
  valorUnitario: number;
  quantidade: number;
  valorTotal: number;
}

export interface ItemOrcamento {
  id: string;
  /** Serviço do catálogo que originou o item, se houver. */
  servicoId: string | null;
  /** Código interno: copiado do catálogo ou digitado. */
  codigo: string;
  codigoExterno: string;
  descricao: string;
  valorUnitario: number;
  quantidade: number;
  valorTotal: number;
  pecas: Peca[];
}

export interface OrcamentoResumo {
  id: string;
  numero: number;
  data: string;
  status: StatusOrcamento;
  clienteRazaoSocial: string;
  clienteCpfCnpj: string;
  total: number;
  atualizadoEm: string;
}

export interface Orcamento extends OrcamentoResumo {
  validade: string | null;
  clienteId: string | null;
  cliente: { cpfCnpj: string; razaoSocial: string; endereco: string; telefone: string; email: string };
  codigoCliente: string;
  itens: ItemOrcamento[];
  subtotal: number;
  desconto: number;
  descontoValor: number;
  descontoTipo: DescontoTipo;
  formaPagamento: string;
  observacoes: string;
  criadoPor: string | null;
  criadoEm: string;
}

export interface RelatorioFoto {
  id: string;
  legenda: string;
  /** Caminho relativo à URL da API. Exige login: precisa ser baixada com o token, não serve direto em <img>. */
  arquivo: string;
}

export interface RelatorioTecnico {
  descricao: string;
  fotos: RelatorioFoto[];
  /** null enquanto o relatório não foi criado. */
  atualizadoEm: string | null;
}

export interface Pagina<T> {
  dados: T[];
  total: number;
  pagina: number;
  porPagina: number;
}

export interface Resumo {
  porStatus: Record<StatusOrcamento, { quantidade: number; total: number }>;
  totalClientes: number;
  itensEstoqueBaixo: number;
}
