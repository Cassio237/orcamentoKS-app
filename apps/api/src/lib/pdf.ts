import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { formatarCodigos, formatarCpfCnpj, formatarMoeda, nomePdf, totalLinha, type Empresa, type Orcamento } from '@orcamentoks/shared';
import { AppError, conflito } from './erros';

/** PDF do orçamento e do relatório técnico: o site e o app baixam este mesmo arquivo. Medidas em pontos (1 mm = 2,835 pt). */
const mm = (n: number) => n * 2.8346;
const MARGEM = mm(14);
const COR = { texto: '#22262c', suave: '#5d6673', linha: '#d5dae1' };
const TAM = { pequeno: 9, corpo: 10, nome: 14, numero: 19, total: 14 };
/** Espaço entre as linhas de um texto. */
const ENTRELINHA = 2;

const resolver = createRequire(import.meta.url).resolve;
const lerFonte = (nome: string) => readFileSync(resolver(`@expo-google-fonts/archivo/${nome}`));
let fontes: { normal: Buffer; forte: Buffer } | undefined;
const carregarFontes = () => (fontes ??= { normal: lerFonte('400Regular/Archivo_400Regular.ttf'), forte: lerFonte('600SemiBold/Archivo_600SemiBold.ttf') });

const data = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const qtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });

interface Estilo { forte?: boolean; tam?: number; cor?: string; alinhar?: 'left' | 'right' | 'center' }
type Imagem = { dados: Buffer; largura: number; altura: number };

/**
 * Prepara a imagem para o PDF: converte WEBP (que PDF não aceita), corrige a rotação da câmera
 * e reduz ao tamanho de impressão, para o arquivo ficar leve.
 */
async function prepararImagem(original: Buffer, max: number, transparente = false): Promise<Imagem> {
  const base = sharp(original).rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true });
  const { data: dados, info } = await (transparente ? base.png() : base.flatten({ background: '#ffffff' }).jpeg({ quality: 82 })).toBuffer({ resolveWithObject: true });
  return { dados, largura: info.width, altura: info.height };
}

function criarFolha(titulo: string) {
  const { normal, forte } = carregarFontes();
  const doc = new PDFDocument({ size: 'A4', margin: MARGEM, lang: 'pt-BR', info: { Title: titulo } });
  doc.registerFont('normal', normal).registerFont('forte', forte);
  const partes: Buffer[] = [];
  doc.on('data', (p: Buffer) => partes.push(p));
  const pronto = new Promise<Buffer>((ok, erro) => doc.on('end', () => ok(Buffer.concat(partes))).on('error', erro));

  const x = MARGEM;
  const largura = doc.page.width - 2 * MARGEM;
  const fim = doc.page.height - MARGEM;
  const estilo = ({ forte: f, tam = TAM.corpo, cor = COR.texto }: Estilo) => doc.font(f ? 'forte' : 'normal').fontSize(tam).fillColor(cor);
  const limpar = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  const opcoes = (l: number, e: Estilo) => ({ width: l, align: e.alinhar ?? ('left' as const), lineGap: ENTRELINHA, features: ['tnum' as const] });

  const f = {
    doc,
    x,
    largura,
    altura(s: string, l: number, e: Estilo = {}) {
      estilo(e);
      return doc.heightOfString(limpar(s), opcoes(l, e));
    },
    /** Escreve e devolve onde o texto terminou. Um texto maior que a folha continua na próxima. */
    texto(s: string, px: number, py: number, l: number, e: Estilo = {}) {
      estilo(e);
      doc.text(limpar(s), px, py, opcoes(l, e));
      return doc.y;
    },
    linha(px: number, py: number, l: number, cor = COR.linha, espessura = 0.75) {
      doc.moveTo(px, py).lineTo(px + l, py).lineWidth(espessura).strokeColor(cor).stroke();
    },
    cabe: (py: number, altura: number) => py + altura <= fim,
    alturaUtil: fim - MARGEM,
    novaPagina() {
      doc.addPage();
      return MARGEM;
    },
    /** O mesmo ponto, ou o topo da próxima folha se o bloco não couber. */
    reservar: (py: number, altura: number) => (py + altura <= fim ? py : f.novaPagina()),
    async terminar() {
      doc.end();
      return pronto;
    },
  };
  return f;
}
type Folha = ReturnType<typeof criarFolha>;

/** Título de seção com um texto embaixo. A cor vale só para o texto. */
function secaoTexto(f: Folha, titulo: string, texto: string, x: number, y: number, largura: number, cor = COR.texto) {
  y = f.reservar(y, 32); // o título não fica sozinho no pé da folha
  return f.texto(texto, x, f.texto(titulo, x, y, largura, { forte: true }) + 3, largura, { cor });
}

/** Emitente, número e cliente: igual no orçamento e no relatório técnico. */
function topo(f: Folha, o: Orcamento, empresa: Empresa, logo: Imagem | null, titulo: string, validade: boolean) {
  const { x, largura } = f;
  const larguraNumero = 170;
  let xEmitente = x;
  let yLogo = MARGEM;
  if (logo) {
    const escala = Math.min(110 / logo.largura, 60 / logo.altura, 1);
    f.doc.image(logo.dados, x, MARGEM, { width: logo.largura * escala });
    xEmitente = x + logo.largura * escala + 14;
    yLogo = MARGEM + logo.altura * escala;
  }
  const larguraEmitente = x + largura - larguraNumero - 16 - xEmitente;
  let yEmitente = f.texto(empresa.nome, xEmitente, MARGEM, larguraEmitente, { forte: true, tam: TAM.nome });
  for (const s of [
    empresa.cpfCnpj && formatarCpfCnpj(empresa.cpfCnpj),
    empresa.endereco,
    [empresa.telefone, empresa.email].filter(Boolean).join('    '),
    empresa.responsavel && `Responsável: ${empresa.responsavel}`,
  ]) if (s) yEmitente = f.texto(s, xEmitente, yEmitente, larguraEmitente);

  const xNumero = x + largura - larguraNumero;
  const direita = { alinhar: 'right' } as const;
  let yNumero = f.texto(titulo, xNumero, MARGEM, larguraNumero, { ...direita, tam: TAM.pequeno, cor: COR.suave });
  yNumero = f.texto(`nº ${o.numero}`, xNumero, yNumero, larguraNumero, { ...direita, forte: true, tam: TAM.numero, cor: empresa.corDestaque });
  yNumero = f.texto(`Emitido em ${data(o.data)}`, xNumero, yNumero, larguraNumero, direita);
  if (validade && o.validade) yNumero = f.texto(`Válido até ${data(o.validade)}`, xNumero, yNumero, larguraNumero, direita);

  let y = Math.max(yLogo, yEmitente, yNumero) + 12;
  f.linha(x, y, largura, COR.texto, 1.5);

  // Os dados do cliente ocupam a largura toda: quando falta um campo, o vizinho fica com o espaço
  y = f.texto('Cliente', x, y + 14, largura, { forte: true }) + 5;
  const c = o.cliente;
  const vao = 18;
  const coluna = (largura - 2 * vao) / 4;
  const larguras = [coluna * 2, coluna, coluna];
  const linhas: [string, string, number][][] = [
    [['Nome', c.razaoSocial, 1], ['CPF/CNPJ', formatarCpfCnpj(c.cpfCnpj), c.telefone ? 1 : 2], ['Telefone', c.telefone, 1]],
    [['Endereço', c.endereco, c.email ? 1 : 3], ['E-mail', c.email, c.endereco ? 2 : 3]],
  ];
  for (const campos of linhas) {
    let col = 0;
    let maior = y;
    for (const [rotulo, valor, colunas] of campos) {
      if (!valor) continue;
      const px = x + larguras.slice(0, col).reduce((a, b) => a + b + vao, 0);
      const l = larguras.slice(col, col + colunas).reduce((a, b) => a + b, 0) + vao * (colunas - 1);
      const yValor = f.texto(rotulo, px, y, l, { tam: TAM.pequeno, cor: COR.suave });
      maior = Math.max(maior, f.texto(valor, px, yValor, l));
      col += colunas;
    }
    if (maior > y) y = maior + 6;
  }
  y += 6;
  f.linha(x, y, largura);

  if (o.codigoCliente) {
    y = secaoTexto(f, 'Informações adicionais', o.codigoCliente, x, y + 14, largura, empresa.corAdicionais) + 12;
    f.linha(x, y, largura);
  }
  return y + 14;
}

function assinaturas(f: Folha, y: number, nomes: string[]) {
  const vao = 40;
  const l = (f.largura - vao) / 2;
  const e = { alinhar: 'center', tam: TAM.pequeno, cor: COR.suave } as const;
  const altura = Math.max(...nomes.map((n) => f.altura(n, l, e)));
  y = f.reservar(y, 56 + altura) + 50;
  nomes.forEach((nome, i) => {
    const px = nomes.length === 1 ? f.x + (f.largura - l) / 2 : f.x + i * (l + vao);
    f.linha(px, y, l, COR.texto);
    f.texto(nome, px, y + 6, l, e);
  });
}

interface LinhaTabela { rotulo: 'Serviço' | 'Peça'; codigos: string; descricao: string; valores: [string, string, string] }

function tabela(f: Folha, o: Orcamento, y: number) {
  const { x, largura } = f;
  const cols = [48, 86, 86]; // Qtd., Valor unit., Total
  const larguraDescricao = largura - cols.reduce((a, b) => a + b, 0) - 10;
  const direita = (py: number, valores: string[], e: Estilo, ultimo?: Estilo) => {
    let px = x + largura - cols.reduce((a, b) => a + b, 0);
    valores.forEach((v, i) => {
      if (v) f.texto(v, px, py, cols[i]!, { ...e, ...(i === 2 ? ultimo : undefined), alinhar: 'right' });
      px += cols[i]!;
    });
  };
  const cabecalho = (py: number) => {
    const e = { tam: TAM.pequeno, cor: COR.suave };
    direita(py, ['Qtd.', 'Valor unit.', 'Total'], e);
    py = f.texto('Descrição', x, py, larguraDescricao, e) + 5;
    f.linha(x, py, largura, COR.texto, 1);
    return py;
  };
  const recuo = (l: LinhaTabela) => (l.rotulo === 'Peça' ? 14 : 0);
  const medir = (l: LinhaTabela) => {
    const w = larguraDescricao - recuo(l);
    return 6 + f.altura(rotulo(l), w, { forte: true }) + f.altura(l.descricao, w);
  };
  const rotulo = (l: LinhaTabela) => (l.codigos ? `${l.rotulo}  ${l.codigos}` : l.rotulo);
  const desenhar = (l: LinhaTabela, py: number) => {
    const servico = l.rotulo === 'Serviço';
    const cor = servico ? COR.texto : COR.suave;
    const px = x + recuo(l);
    const w = larguraDescricao - recuo(l);
    py += 6;
    direita(py, l.valores, { cor }, { forte: servico });
    f.texto(l.rotulo, px, py, w, { forte: true, cor });
    let depois = f.doc.y;
    if (l.codigos) {
      const lr = f.doc.widthOfString(l.rotulo, { features: ['tnum'] }) + 6;
      depois = Math.max(depois, f.texto(l.codigos, px + lr, py + 0.9, w - lr, { tam: TAM.pequeno, cor: COR.suave }));
    }
    return f.texto(l.descricao, px, depois, w, { cor });
  };

  y = f.reservar(y, 70);
  y = cabecalho(f.texto('Serviços e peças', x, y, largura, { forte: true }) + 8);
  for (const item of o.itens) {
    const comValor = item.valorUnitario > 0;
    const linhas: LinhaTabela[] = [
      {
        rotulo: 'Serviço',
        codigos: formatarCodigos(item),
        descricao: item.descricao,
        valores: comValor ? [qtd(item.quantidade), formatarMoeda(item.valorUnitario), formatarMoeda(totalLinha(item))] : ['', '', ''],
      },
      ...item.pecas.map((p): LinhaTabela => ({
        rotulo: 'Peça',
        codigos: formatarCodigos(p),
        descricao: p.nome,
        valores: [qtd(p.quantidade), formatarMoeda(p.valorUnitario), formatarMoeda(p.valorTotal)],
      })),
    ];
    const alturas = linhas.map(medir);
    const total = alturas.reduce((a, b) => a + b, 8);
    const util = f.alturaUtil - 24; // desconta o cabeçalho repetido
    // O serviço e suas peças ficam juntos na mesma folha, a não ser que sozinhos passem de uma folha
    if (!f.cabe(y, total) && total <= util) y = cabecalho(f.novaPagina());
    linhas.forEach((l, i) => {
      // Uma linha mais alta que a folha começa onde está e continua na próxima
      if (!f.cabe(y, alturas[i]! <= util ? alturas[i]! : 60)) y = cabecalho(f.novaPagina());
      y = desenhar(l, y);
    });
    y += 7;
    f.linha(x, y, largura);
  }
  return y;
}

function totais(f: Folha, o: Orcamento, y: number, cor: string) {
  const l = 200;
  const px = f.x + f.largura - l;
  y = f.reservar(y + 10, 75);
  const par = (rotulo: string, valor: string) => {
    f.texto(valor, px, y, l, { alinhar: 'right' });
    y = f.texto(rotulo, px, y, l / 2 + 10, { cor: COR.suave }) + 2;
  };
  par('Subtotal', formatarMoeda(o.subtotal));
  if (o.desconto > 0) par(`Desconto${o.descontoTipo === 'PERCENTUAL' ? ` (${qtd(o.descontoValor)}%)` : ''}`, `− ${formatarMoeda(o.desconto)}`);
  y += 3;
  f.linha(px, y, l, COR.texto, 1.5);
  f.texto('Total', px, y + 9, 60, { forte: true });
  return f.texto(formatarMoeda(o.total), px + 40, y + 6, l - 40, { forte: true, tam: TAM.total, cor, alinhar: 'right' });
}

export async function pdfOrcamento(o: Orcamento, empresa: Empresa, logo: Buffer | null) {
  const f = criarFolha(`Orçamento nº ${o.numero} - ${o.cliente.razaoSocial}`);
  let y = topo(f, o, empresa, logo && (await prepararLogo(logo)), 'Orçamento', true);
  y = totais(f, o, tabela(f, o, y), empresa.corDestaque);

  const blocos = ([['Forma de pagamento', o.formaPagamento], ['Observações', o.observacoes]] as const).filter(([, t]) => t);
  if (blocos.length) {
    const vao = 20;
    const l = blocos.length === 2 ? (f.largura - vao) / 2 : f.largura;
    const altura = Math.max(...blocos.map(([, t]) => f.altura(t, l))) + 18;
    const ladoALado = altura + 28 <= f.alturaUtil;
    y = f.reservar(y + 14, ladoALado ? altura + 14 : 60);
    f.linha(f.x, y, f.largura);
    y += 14;
    // Lado a lado; observações maiores que uma folha usam a largura toda
    if (ladoALado) y = Math.max(...blocos.map(([t, s], i) => secaoTexto(f, t, s, f.x + i * (l + vao), y, l)));
    else for (const [t, s] of blocos) y = secaoTexto(f, t, s, f.x, y, f.largura) + 10;
  }
  assinaturas(f, y, [empresa.responsavel || empresa.nome, `De acordo: ${o.cliente.razaoSocial}`]);
  return f.terminar();
}

export async function pdfRelatorio(o: Orcamento, empresa: Empresa, logo: Buffer | null, descricao: string, fotos: { legenda: string; ler: () => Promise<Buffer> }[]) {
  const f = criarFolha(`Relatório técnico do orçamento nº ${o.numero} - ${o.cliente.razaoSocial}`);
  let y = topo(f, o, empresa, logo && (await prepararLogo(logo)), 'Relatório técnico do orçamento', false);
  if (descricao.trim()) y = secaoTexto(f, 'Descrição', descricao.trim(), f.x, y, f.largura) + 16;

  if (fotos.length) {
    const vao = 14;
    const l = (f.largura - vao) / 2;
    const h = mm(75);
    const legenda = { tam: TAM.pequeno, cor: COR.suave };
    const alturaPar = (i: number) => h + 4 + Math.max(...fotos.slice(i, i + 2).map((p) => (p.legenda ? f.altura(p.legenda, l, legenda) : 0)));
    y = f.reservar(y, 20 + alturaPar(0));
    y = f.texto('Fotos', f.x, y, f.largura, { forte: true }) + 6;
    for (let i = 0; i < fotos.length; i += 2) {
      const altura = alturaPar(i);
      y = f.reservar(y, altura);
      for (const [j, foto] of fotos.slice(i, i + 2).entries()) {
        const px = f.x + j * (l + vao);
        // Uma por vez: 30 fotos abertas juntas pesariam na memória do servidor
        const img = await prepararImagem(await foto.ler(), 1000).catch((e) => {
          throw e instanceof AppError ? e : conflito(`Não foi possível abrir a foto ${i + j + 1} do relatório. Exclua essa foto, envie de novo e gere o PDF outra vez.`);
        });
        f.doc.image(img.dados, px, y, { fit: [l, h], align: 'center', valign: 'center' });
        f.doc.rect(px, y, l, h).lineWidth(0.75).strokeColor(COR.linha).stroke();
        if (foto.legenda) f.texto(foto.legenda, px, y + h + 4, l, legenda);
      }
      y += altura + 12;
    }
  }
  assinaturas(f, y, [empresa.responsavel || empresa.nome]);
  return f.terminar();
}

/** Uma logo que não abre não impede o orçamento de sair. */
const prepararLogo = (logo: Buffer) => prepararImagem(logo, 500, true).catch(() => null);

/** Cabeçalhos da resposta. O arquivo tem dados do cliente: não fica em cache. */
export const cabecalhosPdf = (tipo: 'orcamento' | 'relatorio', numero: number) => ({
  'Content-Type': 'application/pdf',
  'Content-Disposition': `inline; filename="${nomePdf(tipo, numero)}"`,
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
});

/** Gerar PDF usa bem mais processador que as outras rotas. */
export const limitePdf = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
