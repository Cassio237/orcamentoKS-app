import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { caminhoPdf, nomePdf, type Orcamento } from '@orcamentoks/shared';
import { api } from './api';

export type TipoPdf = 'orcamento' | 'relatorio';
type Alvo = Pick<Orcamento, 'id' | 'numero' | 'cliente'>;

/** O PDF é gerado pela API: o mesmo arquivo do site. */
const buscar = async (tipo: TipoPdf, o: Alvo) => {
  const dataUri = await api.baixarPdf(caminhoPdf(tipo, o.id));
  return { nome: nomePdf(tipo, o.numero), dataUri, base64: dataUri.slice(dataUri.indexOf(',') + 1) };
};

/** Guarda na pasta temporária do app, a única que o Expo Go deixa compartilhar. */
async function arquivoTemporario(tipo: TipoPdf, o: Alvo) {
  const { nome, base64 } = await buscar(tipo, o);
  const arquivo = new File(Paths.cache, nome);
  await arquivo.create({ overwrite: true });
  await arquivo.write(base64, { encoding: 'base64' });
  return arquivo;
}

async function baixarNoNavegador(tipo: TipoPdf, o: Alvo) {
  const { nome, dataUri } = await buscar(tipo, o);
  const a = document.createElement('a');
  a.href = dataUri;
  a.download = nome;
  a.click();
}

const cancelou = (e: unknown) => /cancel/i.test(`${(e as { code?: string })?.code} ${(e as Error)?.message}`);

/**
 * Salva o PDF no aparelho. Devolve false se a pessoa desistiu de escolher a pasta.
 * No iPhone, salvar é pelo menu do sistema ("Salvar em Arquivos").
 */
export async function baixarPdf(tipo: TipoPdf, o: Alvo): Promise<boolean> {
  if (Platform.OS === 'ios') {
    await compartilharPdf(tipo, o);
    return false;
  }
  if (Platform.OS === 'web') {
    await baixarNoNavegador(tipo, o);
    return true;
  }
  let pasta: Directory;
  try {
    pasta = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (cancelou(e)) return false;
    throw e;
  }
  const { nome, base64 } = await buscar(tipo, o);
  await pasta.createFile(nome, 'application/pdf').write(base64, { encoding: 'base64' });
  return true;
}

/** Abre o menu de compartilhar (WhatsApp, e-mail...). */
export async function compartilharPdf(tipo: TipoPdf, o: Alvo) {
  if (Platform.OS === 'web') return baixarNoNavegador(tipo, o);
  const arquivo = await arquivoTemporario(tipo, o);
  await Sharing.shareAsync(arquivo.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `${tipo === 'relatorio' ? 'Relatório técnico do orçamento' : 'Orçamento'} nº ${o.numero} - ${o.cliente.razaoSocial}`,
  });
}

/** Abre a impressão do sistema (impressora Wi-Fi, por exemplo). */
export async function imprimirPdf(tipo: TipoPdf, o: Alvo) {
  if (Platform.OS === 'web') return baixarNoNavegador(tipo, o);
  const arquivo = await arquivoTemporario(tipo, o);
  await Print.printAsync({ uri: arquivo.uri });
}
