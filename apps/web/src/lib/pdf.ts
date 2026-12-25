import { caminhoPdf, nomePdf, type Orcamento } from '@orcamentoks/shared';
import { api } from './api';

export type TipoPdf = 'orcamento' | 'relatorio';

function salvar(url: string, nome: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
}

export async function baixarPdf(tipo: TipoPdf, o: Pick<Orcamento, 'id' | 'numero'>) {
  const url = URL.createObjectURL(await api.baixar(caminhoPdf(tipo, o.id)));
  salvar(url, nomePdf(tipo, o.numero));
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

let anterior: { quadro: HTMLIFrameElement; url: string } | undefined;

/**
 * Abre a janela de impressão com o PDF da API, sem sair da página.
 * Devolve false se o navegador não exibe PDF (comum no celular): nesse caso o arquivo é baixado.
 */
export async function imprimirPdf(tipo: TipoPdf, o: Pick<Orcamento, 'id' | 'numero'>): Promise<boolean> {
  if (!navigator.pdfViewerEnabled) {
    await baixarPdf(tipo, o);
    return false;
  }
  const url = URL.createObjectURL(await api.baixar(caminhoPdf(tipo, o.id)));
  // O quadro fica na página até a próxima impressão: removê-lo antes fecharia a janela de imprimir
  if (anterior) {
    anterior.quadro.remove();
    URL.revokeObjectURL(anterior.url);
  }
  const quadro = document.createElement('iframe');
  anterior = { quadro, url };
  quadro.title = 'PDF para impressão';
  quadro.setAttribute('aria-hidden', 'true');
  quadro.tabIndex = -1;
  // display:none impede a impressão em alguns navegadores
  quadro.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  await new Promise<void>((ok) => {
    quadro.onload = () => ok();
    quadro.src = url;
    document.body.append(quadro);
  });
  quadro.contentWindow?.focus();
  quadro.contentWindow?.print();
  return true;
}
