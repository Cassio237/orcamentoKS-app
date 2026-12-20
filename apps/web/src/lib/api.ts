import type { Sessao } from '@orcamentoks/shared';

/**
 * URL da API, nesta ordem: config.js (editável depois do deploy) → VITE_API_URL (no build) → mesmo endereço.
 */
export const API_URL = (window.__ORCAMENTOKS__?.apiUrl || import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '');

/** Monta a URL de um arquivo servido pela API (ex.: logo). */
export const urlArquivo = (caminho: string | null | undefined) => (caminho ? `${API_URL}${caminho}` : undefined);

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
// O token de acesso fica só na memória (some ao fechar a aba). A renovação usa um cookie
// httpOnly, que JavaScript não consegue ler: um script malicioso não consegue roubar a sessão.
let tokenAcesso: string | null = null;
let expiraEm = 0;
let aoMudarSessao: ((s: Sessao | null) => void) | null = null;

export const definirAoMudarSessao = (fn: (s: Sessao | null) => void) => (aoMudarSessao = fn);

export function aplicarSessao(s: Sessao | null) {
  tokenAcesso = s?.token ?? null;
  expiraEm = s ? Date.now() + s.expiraEm * 1000 : 0;
  aoMudarSessao?.(s);
}

async function bruto(metodo: string, caminho: string, corpo?: unknown, comToken = true): Promise<Response> {
  const ehForm = corpo instanceof FormData;
  try {
    return await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      credentials: 'include',
      headers: {
        ...(corpo !== undefined && !ehForm ? { 'Content-Type': 'application/json' } : {}),
        ...(comToken && tokenAcesso ? { Authorization: `Bearer ${tokenAcesso}` } : {}),
      },
      body: corpo === undefined ? undefined : ehForm ? corpo : JSON.stringify(corpo),
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique sua internet.');
  }
}

async function lerResposta<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, dados.erro ?? 'Erro inesperado', dados.campos, dados.codigo);
  return dados as T;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Uma renovação por vez, mesmo com várias requisições falhando juntas. */
let renovando: Promise<Sessao | null> | null = null;
export function renovarSessao(): Promise<Sessao | null> {
  renovando ??= (async () => {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const r = await bruto('POST', '/auth/renovar', {}, false);
      if (r.status === 409) {
        await esperar(400); // outra aba renovou ao mesmo tempo; o cookie novo já chegou
        continue;
      }
      if (!r.ok || r.status === 204) {
        aplicarSessao(null);
        return null;
      }
      const s = await lerResposta<Sessao>(r);
      aplicarSessao(s);
      return s;
    }
    aplicarSessao(null);
    return null;
  })().finally(() => (renovando = null));
  return renovando;
}

async function autenticada(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
  // Renova um pouco antes de expirar, para não perder requisições
  if (tokenAcesso && Date.now() > expiraEm - 30_000) await renovarSessao();
  let r = await bruto(metodo, caminho, corpo);
  if (r.status === 401 && tokenAcesso) {
    const s = await renovarSessao();
    if (s) r = await bruto(metodo, caminho, corpo);
  }
  return r;
}

const requisicao = async <T>(metodo: string, caminho: string, corpo?: unknown) => lerResposta<T>(await autenticada(metodo, caminho, corpo));

export const api = {
  get: <T>(c: string) => requisicao<T>('GET', c),
  post: <T>(c: string, b?: unknown) => requisicao<T>('POST', c, b ?? {}),
  put: <T>(c: string, b: unknown) => requisicao<T>('PUT', c, b),
  patch: <T>(c: string, b: unknown) => requisicao<T>('PATCH', c, b),
  delete: (c: string) => requisicao<void>('DELETE', c),
  enviarArquivo: <T>(c: string, arquivo: Blob, nome: string, metodo: 'PUT' | 'POST' = 'PUT') => {
    const f = new FormData();
    f.append('arquivo', arquivo, nome);
    return requisicao<T>(metodo, c, f);
  },
  /** Baixa um arquivo que exige login (um <img src> comum não envia o token). */
  baixar: async (c: string): Promise<Blob> => {
    const r = await autenticada('GET', c);
    return r.ok ? r.blob() : lerResposta<never>(r);
  },
};

export const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const mensagemErro = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado');
