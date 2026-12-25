/** Importação de peças e serviços por planilha: POST /estoque/importar e POST /servicos/importar. */
export const PLANILHA_MAX_BYTES = 2 * 1024 * 1024;
export const PLANILHA_MAX_LINHAS = 5000;
export const PLANILHA_COLUNAS = ['código', 'descrição', 'preço'] as const;

export interface ResultadoImportacao {
  /** true: só conferiu o arquivo, nada foi gravado. */
  simulacao: boolean;
  criados: number;
  atualizados: number;
  /** Já cadastrados com a mesma descrição e o mesmo preço. */
  iguais: number;
  /** A planilha tem a coluna opcional de quantidade (só peças). */
  temQuantidade: boolean;
  /** Peças já cadastradas cujo saldo em estoque muda. */
  quantidadesAlteradas: number;
  /** Linhas que ficam de fora. A lista traz no máximo as 100 primeiras. */
  totalErros: number;
  erros: { linha: number; mensagem: string }[];
}
