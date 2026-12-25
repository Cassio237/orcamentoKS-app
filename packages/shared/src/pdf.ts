/** Nome do arquivo baixado: "orcamento-1010.pdf" ou "relatorio-tecnico-1010.pdf". */
export const nomePdf = (tipo: 'orcamento' | 'relatorio', numero: number) => `${tipo === 'relatorio' ? 'relatorio-tecnico' : 'orcamento'}-${numero}.pdf`;

/** Caminho do PDF na API. */
export const caminhoPdf = (tipo: 'orcamento' | 'relatorio', orcamentoId: string) => `/orcamentos/${orcamentoId}/${tipo === 'relatorio' ? 'relatorio/pdf' : 'pdf'}`;
