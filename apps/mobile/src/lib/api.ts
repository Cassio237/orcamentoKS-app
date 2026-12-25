import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import type { Sessao } from '@orcamentoks/shared';
import { cofre } from './armazenamentoSeguro';

/**
 * Endereço da API:
 * 1. EXPO_PUBLIC_API_URL, se definido (produção);
 * 2. em desenvolvimento, o IP do computador que roda o Expo, porta 3333.
 */
function descobrirApiUrl() {
  const definido = process.env.EXPO_PUBLIC_API_URL;
  if (definido) return definido.replace(/\/$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:3333/api/v1`;
  return 'http://localhost:3333/api/v1';
}

export const API_URL = descobrirApiUrl();
export const urlArquivo = (caminho: string | null | undefined) => (caminho ? `${API_URL}${caminho}` : undefined);

/** Nome que aparece em "Dispositivos conectados" no site e no app. */
const NOME_DISPOSITIVO = `App ${Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'}${
  Device.modelName ? ` (${Device.modelName})` : ''
}`;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public campos?: Record<string, string>,
    public codigo?: string,
  ) {
    super(message);
  }
}

// ---------- Sessão ----------
// Token de acesso: só na memória (dura 15 min). Token de renovação: no cofre do aparelho.
let tokenAcesso: string | null = null;
let expiraEm = 0;
let aoMudarSessao: ((s: Sessao | null) => void) | null = null;
export const definirAoMudarSessao = (fn: (s: Sessao | null) => void) => (aoMudarSessao = fn);

export async function aplicarSessao(s: Sessao | null) {
  tokenAcesso = s?.token ?? null;
  expiraEm = s ? Date.now() + s.expiraEm * 1000 : 0;
  if (s?.tokenRenovacao) await cofre.gravar(s.tokenRenovacao);
  if (!s) await cofre.apagar();
  aoMudarSessao?.(s);
}

const cabecalhosApp = { 'X-Cliente': 'app', 'X-Dispositivo': NOME_DISPOSITIVO };

async function bruto(metodo: string, caminho: string, corpo?: unknown, comToken = true, espera = corpo instanceof FormData ? 90_000 : 20_000): Promise<Response> {
  const ehForm = corpo instanceof FormData;
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), espera); // fotos e PDF demoram mais no 4G
  try {
    return await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      signal: controle.signal,
      headers: {
        ...cabecalhosApp,
        ...(corpo !== undefined && !ehForm ? { 'Content-Type': 'application/json' } : {}),
        ...(comToken && tokenAcesso ? { Authorization: `Bearer ${tokenAcesso}` } : {}),
      },
      body: corpo === undefined ? undefined : ehForm ? corpo : JSON.stringify(corpo),
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique sua internet.');
  } finally {
    clearTimeout(limite);
  }
}

async function lerResposta<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, dados.erro ?? 'Erro inesperado', dados.campos, dados.codigo);
  return dados as T;
}

/** Uma renovação por vez, mesmo que várias telas peçam ao mesmo tempo. */
let renovando: Promise<Sessao | null> | null = null;
export function renovarSessao(): Promise<Sessao | null> {
  renovando ??= (async () => {
    const tokenRenovacao = await cofre.ler();
    if (!tokenRenovacao) {
      await aplicarSessao(null);
      return null;
    }
    let r: Response;
    try {
      r = await bruto('POST', '/auth/renovar', { tokenRenovacao }, false);
    } catch (e) {
      // Sem internet: mantém o token guardado para tentar de novo depois
      throw e;
    }
    if (!r.ok || r.status === 204) {
      await aplicarSessao(null);
      return null;
    }
    const s = await lerResposta<Sessao>(r);
    await aplicarSessao(s);
    return s;
  })().finally(() => (renovando = null));
  return renovando;
}

async function autenticada(metodo: string, caminho: string, corpo?: unknown, espera?: number): Promise<Response> {
  if (tokenAcesso && Date.now() > expiraEm - 30_000) await renovarSessao();
  let r = await bruto(metodo, caminho, corpo, true, espera);
  if (r.status === 401 && tokenAcesso) {
    const s = await renovarSessao();
    if (s) r = await bruto(metodo, caminho, corpo, true, espera);
  }
  return r;
}

const requisicao = async <T>(metodo: string, caminho: string, corpo?: unknown) => lerResposta<T>(await autenticada(metodo, caminho, corpo));

/** Converte para "data:image/...;base64,...", que serve em <Image> e para gravar em arquivo. */
export const paraDataUri = (blob: Blob) =>
  new Promise<string>((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => erro(new Error('Não foi possível ler o arquivo'));
    r.readAsDataURL(blob);
  });

async function baixar(caminho: string, espera?: number): Promise<string> {
  const r = await autenticada('GET', caminho, undefined, espera);
  return r.ok ? paraDataUri(await r.blob()) : lerResposta<never>(r);
}

export interface ArquivoLocal { uri: string; nome: string; tipo: string }

export const api = {
  get: <T>(c: string) => requisicao<T>('GET', c),
  post: <T>(c: string, b?: unknown) => requisicao<T>('POST', c, b ?? {}),
  put: <T>(c: string, b: unknown) => requisicao<T>('PUT', c, b),
  patch: <T>(c: string, b: unknown) => requisicao<T>('PATCH', c, b),
  delete: (c: string) => requisicao<void>('DELETE', c),
  /** Envia um arquivo do aparelho (uri local) como multipart, campo "arquivo". */
  enviarArquivo: <T>(c: string, arquivo: ArquivoLocal, metodo: 'PUT' | 'POST' = 'PUT') => {
    const f = new FormData();
    if (Platform.OS === 'web') {
      // No navegador, a uri é um blob: precisa virar arquivo de verdade
      return fetch(arquivo.uri)
        .then((r) => r.blob())
        .then((b) => {
          f.append('arquivo', b, arquivo.nome);
          return requisicao<T>(metodo, c, f);
        });
    }
    f.append('arquivo', { uri: arquivo.uri, name: arquivo.nome, type: arquivo.tipo } as unknown as Blob);
    return requisicao<T>(metodo, c, f);
  },
  /** Baixa uma imagem que exige login. */
  baixarImagem: (c: string) => baixar(c),
  /** Um relatório com muitas fotos demora mais para gerar e baixar. */
  baixarPdf: (c: string) => baixar(c, 90_000),
};

export const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return p ? `?${p}` : '';
};

export const mensagemErro = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado');
