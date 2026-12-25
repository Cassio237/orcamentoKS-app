import type { FastifyRequest } from 'fastify';
import { parse } from 'csv-parse/sync';
import { unzipSync } from 'fflate';
import lerExcel from 'read-excel-file/node';
import { PLANILHA_COLUNAS, PLANILHA_MAX_BYTES, PLANILHA_MAX_LINHAS } from '@orcamentoks/shared';
import { AppError } from './erros';

/**
 * Uma linha da planilha, ainda sem validar. Números são null quando não dá para entender o valor;
 * `quantidade` é undefined quando a coluna não existe ou a célula está vazia.
 */
export interface LinhaPlanilha { linha: number; codigo: string; descricao: string; preco: number | null; quantidade?: number | null }
export interface Planilha { temQuantidade: boolean; linhas: LinhaPlanilha[] }
type Tabela = { linha: number; celulas: unknown[] }[];

const NOMES = {
  codigo: ['codigo', 'cod', 'codigoexterno', 'codexterno', 'referencia', 'ref'],
  descricao: ['descricao', 'nome', 'produto', 'peca', 'servico', 'item'],
  preco: ['preco', 'valor', 'precounitario', 'valorunitario', 'precobase', 'precovenda', 'precodevenda'],
};
/** Coluna opcional, usada só nas peças. */
const NOMES_QUANTIDADE = ['quantidade', 'qtd', 'qtde', 'quant', 'quantidadeestoque', 'quantidadeemestoque', 'qtdestoque', 'qtdeestoque', 'estoque', 'saldo'];
/** "Preço (R$)" → "preco" */
const normalizar = (v: unknown) =>
  String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)|r\$/g, '').replace(/[^a-z0-9]/g, '');
const textoCelula = (v: unknown) => (v instanceof Date ? v.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : String(v ?? '')).replace(/\s+/g, ' ').trim();

/** Aceita número ou texto: "R$ 1.234,56", "1234.56", "12,5". Só com pontos de milhar ("1.234"), vale mil duzentos e trinta e quatro. */
export function lerNumero(v: unknown, casas = 2): number | null {
  const arredondar = (n: number) => (Number.isFinite(n) ? Math.round(n * 10 ** casas) / 10 ** casas : null);
  if (typeof v === 'number') return arredondar(v);
  let s = String(v ?? '').replace(/R\$|\s/gi, '');
  if (!/^-?\d[\d.,]*$/.test(s)) return null;
  const virgula = s.lastIndexOf(',');
  const ponto = s.lastIndexOf('.');
  if (virgula >= 0 && ponto >= 0) s = virgula > ponto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (virgula >= 0) s = s.replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return arredondar(Number(s));
}

/** O Excel em português costuma salvar CSV em Windows-1252, e não em UTF-8. */
function decodificar(dados: Buffer) {
  if (dados[0] === 0xff && dados[1] === 0xfe) return new TextDecoder('utf-16le').decode(dados);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(dados);
  } catch {
    return new TextDecoder('windows-1252').decode(dados);
  }
}

function lerCsv(dados: Buffer): Tabela[] {
  const texto = decodificar(dados);
  if (texto.includes('\0')) throw new AppError(400, 'Use uma planilha .csv ou .xlsx');
  // Um separador por tentativa: vale aquele em que o cabeçalho aparece
  return [';', ',', '\t'].flatMap((delimiter) => {
    try {
      const registros = parse(texto, { delimiter, info: true, relax_column_count: true, relax_quotes: true, skip_empty_lines: true, to: PLANILHA_MAX_LINHAS + 20 }) as unknown as { record: string[]; info: { lines: number } }[];
      return [registros.map((r) => ({ linha: r.info.lines, celulas: r.record }))];
    } catch {
      return []; // aspas sem fechar, por exemplo
    }
  });
}

async function lerXlsx(dados: Buffer): Promise<Tabela[]> {
  try {
    // Um arquivo pequeno pode se expandir em gigabytes: confere o tamanho antes de abrir
    let total = 0;
    unzipSync(dados, { filter: (f) => ((total += f.originalSize), false) });
    if (total > 60 * 1024 * 1024) throw new AppError(413, 'Planilha muito grande. Divida em arquivos menores.');
    const abas = await lerExcel(dados);
    return abas.map((a) => a.data.map((celulas, i) => ({ linha: i + 1, celulas })));
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(400, 'Não foi possível abrir a planilha. Salve de novo como .xlsx ou .csv, sem senha.');
  }
}

export async function lerPlanilha(dados: Buffer): Promise<Planilha> {
  if (dados.subarray(0, 4).toString('hex') === 'd0cf11e0') {
    throw new AppError(400, 'Este é um Excel antigo (.xls) ou com senha. Abra no Excel e salve como .xlsx ou .csv, sem senha.');
  }
  const tabelas = dados.subarray(0, 2).toString() === 'PK' ? await lerXlsx(dados) : lerCsv(dados);

  let melhor: { achadas: string[]; cabecalho: string[] } = { achadas: [], cabecalho: [] };
  for (const tabela of tabelas) {
    // O cabeçalho pode vir depois de um título
    for (const [i, { celulas }] of tabela.slice(0, 10).entries()) {
      const nomes = celulas.map(normalizar);
      const coluna = (opcoes: string[]) => opcoes.map((o) => nomes.indexOf(o)).find((c) => c >= 0) ?? -1;
      const c = { codigo: coluna(NOMES.codigo), descricao: coluna(NOMES.descricao), preco: coluna(NOMES.preco) };
      const achadas = PLANILHA_COLUNAS.filter((_, k) => Object.values(c)[k]! >= 0);
      if (achadas.length > melhor.achadas.length) melhor = { achadas, cabecalho: celulas.map(textoCelula).filter(Boolean) };
      if (achadas.length < 3) continue;

      const cQuantidade = coluna(NOMES_QUANTIDADE);
      const linhas = tabela
        .slice(i + 1)
        .map(({ linha, celulas: x }) => ({ linha, codigo: textoCelula(x[c.codigo]), descricao: textoCelula(x[c.descricao]), precoBruto: x[c.preco], qtdBruta: textoCelula(x[cQuantidade]) ? x[cQuantidade] : undefined }))
        .filter((l) => l.codigo || l.descricao || textoCelula(l.precoBruto));
      if (!linhas.length) throw new AppError(400, 'A planilha só tem o cabeçalho, sem nenhuma linha para importar');
      if (linhas.length > PLANILHA_MAX_LINHAS) throw new AppError(400, `A planilha pode ter até ${PLANILHA_MAX_LINHAS} linhas. Divida em mais arquivos.`);
      return {
        temQuantidade: cQuantidade >= 0,
        linhas: linhas.map(({ precoBruto, qtdBruta, ...l }) => ({ ...l, preco: lerNumero(precoBruto), quantidade: qtdBruta === undefined ? undefined : lerNumero(qtdBruta, 3) })),
      };
    }
  }
  const faltam = PLANILHA_COLUNAS.filter((c) => !melhor.achadas.includes(c));
  if (faltam.length === PLANILHA_COLUNAS.length) throw new AppError(400, 'Não encontrei o cabeçalho. A primeira linha precisa ter as colunas código, descrição e preço.');
  const lidas = melhor.cabecalho.slice(0, 15).map((c) => c.slice(0, 40)).join(', ');
  throw new AppError(400, `${faltam.length === 1 ? 'Falta a coluna' : 'Faltam as colunas'}: ${faltam.join(' e ')}. O cabeçalho do arquivo tem: ${lidas}.`);
}

/** Lê a planilha enviada (multipart, campo "arquivo"). */
export async function receberPlanilha(req: FastifyRequest) {
  const arquivo = await req.file({ limits: { fileSize: PLANILHA_MAX_BYTES, files: 1 } });
  if (!arquivo) throw new AppError(400, 'Envie a planilha no campo "arquivo"');
  return lerPlanilha(await arquivo.toBuffer());
}

/** Ler planilha pesa mais que as outras rotas. */
export const limitePlanilha = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
