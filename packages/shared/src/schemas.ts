import { z } from 'zod';
import { validarCpfCnpj, somenteDigitos } from './documento';
import { STATUS_ORCAMENTO, PAPEIS } from './status';

const texto = (max: number) => z.string().trim().max(max);
const obrigatorio = (max: number, msg = 'Campo obrigatório') => z.string().trim().min(1, msg).max(max);
const dinheiro = z.coerce.number({ message: 'Valor inválido' }).min(0, 'Não pode ser negativo').max(999_999_999);
const quantidade = z.coerce.number({ message: 'Quantidade inválida' }).min(0, 'Não pode ser negativa').max(9_999_999);

export const cpfCnpjSchema = z
  .string()
  .trim()
  .refine(validarCpfCnpj, 'CPF/CNPJ inválido')
  .transform(somenteDigitos);

const cpfCnpjOpcional = z
  .string()
  .trim()
  .refine((v) => v === '' || validarCpfCnpj(v), 'CPF/CNPJ inválido')
  .transform(somenteDigitos);

const emailOpcional = z.union([z.literal(''), z.string().trim().email('E-mail inválido')]);

// ---------- Auth ----------
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  senha: z.string().min(1, 'Informe a senha'),
});

export const senhaSchema = z.string().min(8, 'Mínimo de 8 caracteres').max(128);

export const cadastroSchema = z.object({
  empresaNome: obrigatorio(120, 'Informe o nome da empresa'),
  nome: obrigatorio(120, 'Informe seu nome'),
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  senha: senhaSchema,
});

export const esqueciSenhaSchema = z.object({ email: z.string().trim().toLowerCase().email('E-mail inválido') });
export const redefinirSenhaSchema = z.object({ token: z.string().min(20, 'Link inválido'), senha: senhaSchema });
export const tokenSchema = z.object({ token: z.string().min(20, 'Link inválido') });

// ---------- Empresa ----------
export const LOGO_MAX_BYTES = 1024 * 1024;
export const LOGO_TIPOS = ['image/png', 'image/jpeg', 'image/webp'];
export const empresaSchema = z.object({
  nome: obrigatorio(120),
  cpfCnpj: cpfCnpjOpcional,
  endereco: texto(200),
  telefone: texto(30),
  email: emailOpcional,
  responsavel: texto(120),
  validadePadraoDias: z.coerce.number().int().min(1).max(365),
  observacoesPadrao: texto(2000),
  permitirSemEstoque: z.boolean().optional(),
});

// ---------- Usuários ----------
export const usuarioCriarSchema = z.object({
  nome: obrigatorio(120),
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  senha: senhaSchema,
  papel: z.enum(PAPEIS),
});

export const usuarioAtualizarSchema = z.object({
  nome: obrigatorio(120),
  papel: z.enum(PAPEIS),
  senha: z.union([z.literal(''), senhaSchema]).optional(),
});

export const trocarSenhaSchema = z.object({
  senhaAtual: z.string().min(1, 'Informe a senha atual'),
  novaSenha: senhaSchema,
});

// ---------- Clientes ----------
export const clienteSchema = z.object({
  cpfCnpj: cpfCnpjSchema,
  razaoSocial: obrigatorio(160),
  endereco: texto(200),
  telefone: texto(30),
  email: emailOpcional,
});

// ---------- Fotos ----------
export const FOTO_MAX_BYTES = 5 * 1024 * 1024;
export const RELATORIO_MAX_FOTOS = 30;

// ---------- Estoque ----------
// Campos .optional(): se o cliente não enviar (ex.: versão antiga do app), o valor salvo é mantido.
export const itemEstoqueSchema = z.object({
  nome: obrigatorio(160),
  /** Código interno. Vazio no cadastro: a API gera um (PC-0001). */
  codigo: texto(60),
  codigoExterno: texto(60).optional(),
  informacoes: texto(2000).optional(),
  unidade: obrigatorio(10).default('UN'),
  precoUnitario: dinheiro,
  quantidadeEstoque: quantidade,
});

export const ajusteEstoqueSchema = z.object({
  delta: z.coerce.number().refine((v) => v !== 0, 'Informe um valor diferente de zero'),
  motivo: texto(200),
});

// ---------- Serviços (catálogo) ----------
export const servicoSchema = z.object({
  nome: obrigatorio(160),
  /** Código interno. Vazio no cadastro: a API gera um (SV-0001). */
  codigo: texto(60),
  codigoExterno: texto(60),
  precoBase: dinheiro,
});

// ---------- Orçamentos ----------
/** Se não forem enviados, a API copia os códigos do catálogo ou do estoque vinculado. */
const codigosCopiados = { codigo: texto(60).optional(), codigoExterno: texto(60).optional() };

export const pecaSchema = z.object({
  nome: obrigatorio(160, 'Informe o nome da peça'),
  itemEstoqueId: z.string().nullable().optional(),
  ...codigosCopiados,
  valorUnitario: dinheiro,
  quantidade: quantidade,
});

export const itemOrcamentoSchema = z.object({
  servicoId: z.string().nullable().optional(),
  ...codigosCopiados,
  descricao: obrigatorio(2000, 'Descreva o serviço'),
  valorUnitario: dinheiro,
  quantidade: quantidade,
  pecas: z.array(pecaSchema).max(200),
});

export const orcamentoSchema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida'),
  validade: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')]).optional(),
  clienteId: z.string().nullable().optional(),
  cliente: z.object({
    cpfCnpj: cpfCnpjSchema,
    razaoSocial: obrigatorio(160),
    endereco: texto(200),
    telefone: texto(30),
    email: emailOpcional.optional().default(''),
  }),
  /** Informações adicionais: pedidos, requisições de compra e outras referências do cliente, uma por linha */
  codigoCliente: texto(2000).optional(),
  salvarCliente: z.boolean().optional().default(false),
  itens: z.array(itemOrcamentoSchema).min(1, 'Adicione pelo menos um item').max(200),
  descontoValor: dinheiro,
  descontoTipo: z.enum(['PERCENTUAL', 'VALOR']),
  formaPagamento: texto(200),
  observacoes: texto(4000),
});

export const statusSchema = z.object({ status: z.enum(STATUS_ORCAMENTO) });

// ---------- Relatório técnico ----------
export const relatorioSchema = z.object({ descricao: texto(20_000) });
export const relatorioFotoSchema = z.object({ legenda: texto(300) });
export const relatorioOrdemSchema = z.object({ ids: z.array(z.string()).max(RELATORIO_MAX_FOTOS) });

export const listaQuerySchema = z.object({
  busca: z.string().trim().max(100).optional().default(''),
  pagina: z.coerce.number().int().min(1).optional().default(1),
  porPagina: z.coerce.number().int().min(1).max(100).optional().default(20),
});

/** `codigo`: busca exata pelo código interno. */
export const estoqueListaQuerySchema = listaQuerySchema.extend({ codigo: texto(60).optional() });

export const orcamentoListaQuerySchema = listaQuerySchema.extend({
  status: z.enum(STATUS_ORCAMENTO).optional(),
});

export type LoginInput = z.input<typeof loginSchema>;
export type CadastroInput = z.input<typeof cadastroSchema>;
export type EmpresaInput = z.input<typeof empresaSchema>;
export type ClienteInput = z.input<typeof clienteSchema>;
export type ItemEstoqueInput = z.input<typeof itemEstoqueSchema>;
export type ServicoInput = z.input<typeof servicoSchema>;
export type OrcamentoInput = z.input<typeof orcamentoSchema>;
export type UsuarioCriarInput = z.input<typeof usuarioCriarSchema>;
export type UsuarioAtualizarInput = z.input<typeof usuarioAtualizarSchema>;
