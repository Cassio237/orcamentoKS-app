import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { formatarCpfCnpj, formatarMoeda, totalLinha, type Empresa, type Orcamento } from '@orcamentoks/shared';
import { urlArquivo } from './api';
import { formatarData, formatarQtd } from './utils';

const esc = (s: string | null | undefined) => (s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const quebras = (s: string) => esc(s).replace(/\n/g, '<br>');

/** Baixa a logo e embute no HTML (o gerador de PDF nem sempre carrega imagens da internet). */
async function logoEmbutida(caminho: string | null): Promise<string | null> {
  const url = urlArquivo(caminho);
  if (!url) return null;
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise((ok, erro) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = erro;
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Mesmo layout do orçamento impresso pelo site. */
export async function htmlOrcamento(o: Orcamento, empresa: Empresa) {
  const logo = await logoEmbutida(empresa.logo);
  const itens = o.itens
    .map(
      (i) => `
      <tbody class="item">
        <tr>
          <td>${i.tipo ? `<b>${esc(i.tipo)}:</b> ` : ''}${quebras(i.descricao)}</td>
          <td class="n">${i.valorUnitario > 0 ? formatarQtd(i.quantidade) : ''}</td>
          <td class="n">${i.valorUnitario > 0 ? formatarMoeda(i.valorUnitario) : ''}</td>
          <td class="n b">${i.valorUnitario > 0 ? formatarMoeda(totalLinha(i)) : ''}</td>
        </tr>
        ${i.pecas
          .map(
            (p) => `<tr class="peca"><td style="padding-left:14px">${esc(p.nome)}</td><td class="n">${formatarQtd(p.quantidade)}</td><td class="n">${formatarMoeda(p.valorUnitario)}</td><td class="n">${formatarMoeda(p.valorTotal)}</td></tr>`,
          )
          .join('')}
      </tbody>`,
    )
    .join('');

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; color: #22262c; font-size: 10.5pt; margin: 0; }
  .n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .b { font-weight: 600; }
  header { display: flex; justify-content: space-between; gap: 20px; border-bottom: 2px solid #22262c; padding-bottom: 14px; }
  .emitente { display: flex; gap: 14px; align-items: flex-start; }
  .emitente img { max-height: 60px; max-width: 110px; object-fit: contain; }
  .emitente p { margin: 1px 0; }
  .nome { font-size: 14pt; font-weight: 600; }
  .numero { text-align: right; }
  .numero .rot { color: #5d6673; font-size: 9.5pt; }
  .numero .num { color: #2340a0; font-size: 22pt; font-weight: 600; line-height: 1.1; }
  section { padding: 14px 0; border-bottom: 1px solid #d5dae1; }
  h2 { font-size: 10.5pt; margin: 0 0 6px; }
  .suave { color: #5d6673; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 500; color: #5d6673; font-size: 9.5pt; border-bottom: 1.5px solid #22262c; padding: 6px 4px; }
  td { padding: 6px 4px; vertical-align: top; }
  tbody.item { border-bottom: 1px solid #d5dae1; page-break-inside: avoid; }
  tr.peca td { color: #5d6673; padding-top: 2px; padding-bottom: 2px; }
  .totais { margin-left: auto; width: 260px; margin-top: 12px; }
  .totais div { display: flex; justify-content: space-between; padding: 2px 0; }
  .totais .final { border-top: 2px solid #22262c; margin-top: 6px; padding-top: 6px; font-weight: 600; }
  .totais .final span:last-child { color: #2340a0; font-size: 14pt; }
  .duas { display: flex; gap: 20px; } .duas > div { flex: 1; }
  .assinaturas { display: flex; gap: 40px; margin-top: 56px; text-align: center; color: #5d6673; font-size: 9.5pt; }
  .assinaturas div { flex: 1; border-top: 1px solid #22262c; padding-top: 6px; }
</style></head><body>
<header>
  <div class="emitente">
    ${logo ? `<img src="${logo}" alt="">` : ''}
    <div>
      <p class="nome">${esc(empresa.nome)}</p>
      ${empresa.cpfCnpj ? `<p>${formatarCpfCnpj(empresa.cpfCnpj)}</p>` : ''}
      ${empresa.endereco ? `<p>${esc(empresa.endereco)}</p>` : ''}
      <p>${[empresa.telefone, empresa.email].filter(Boolean).map(esc).join(' &nbsp;&nbsp; ')}</p>
      ${empresa.responsavel ? `<p>Responsável: ${esc(empresa.responsavel)}</p>` : ''}
    </div>
  </div>
  <div class="numero">
    <div class="rot">Orçamento</div>
    <div class="num">nº ${o.numero}</div>
    <div>Emitido em ${formatarData(o.data)}</div>
    ${o.validade ? `<div>Válido até ${formatarData(o.validade)}</div>` : ''}
  </div>
</header>
<section>
  <h2>Cliente</h2>
  <div>${esc(o.cliente.razaoSocial)}</div>
  <div class="suave">${[formatarCpfCnpj(o.cliente.cpfCnpj), o.cliente.telefone, o.cliente.email].filter(Boolean).map(esc).join(' &nbsp;&nbsp; ')}</div>
  ${o.cliente.endereco ? `<div class="suave">${esc(o.cliente.endereco)}</div>` : ''}
</section>
<section style="border-bottom:0">
  <h2>Serviços e peças</h2>
  <table>
    <thead><tr><th>Descrição</th><th class="n" style="width:60px">Qtd.</th><th class="n" style="width:95px">Valor unit.</th><th class="n" style="width:95px">Total</th></tr></thead>
    ${itens}
  </table>
  <div class="totais">
    <div><span class="suave">Subtotal</span><span class="n">${formatarMoeda(o.subtotal)}</span></div>
    ${o.desconto > 0 ? `<div><span class="suave">Desconto${o.descontoTipo === 'PERCENTUAL' ? ` (${o.descontoValor}%)` : ''}</span><span class="n">− ${formatarMoeda(o.desconto)}</span></div>` : ''}
    <div class="final"><span>Total</span><span class="n">${formatarMoeda(o.total)}</span></div>
  </div>
</section>
${
  o.formaPagamento || o.observacoes
    ? `<section class="duas" style="border-top:1px solid #d5dae1;border-bottom:0">
        ${o.formaPagamento ? `<div><h2>Forma de pagamento</h2><div>${quebras(o.formaPagamento)}</div></div>` : ''}
        ${o.observacoes ? `<div><h2>Observações</h2><div>${quebras(o.observacoes)}</div></div>` : ''}
      </section>`
    : ''
}
<div class="assinaturas"><div>${esc(empresa.responsavel || empresa.nome)}</div><div>De acordo: ${esc(o.cliente.razaoSocial)}</div></div>
</body></html>`;
}

/** Gera o PDF e abre o menu de compartilhar (WhatsApp, e-mail, salvar em arquivos...). */
export async function compartilharPdf(o: Orcamento, empresa: Empresa) {
  const html = await htmlOrcamento(o, empresa);
  if (Platform.OS === 'web') return Print.printAsync({ html });
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (!(await Sharing.isAvailableAsync())) return Print.printAsync({ uri });
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `Orçamento nº ${o.numero} - ${o.cliente.razaoSocial}`,
  });
}

/** Abre a impressão do sistema (impressora Wi-Fi ou "Salvar como PDF"). */
export async function imprimir(o: Orcamento, empresa: Empresa) {
  await Print.printAsync({ html: await htmlOrcamento(o, empresa) });
}
