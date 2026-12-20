import type { FastifyInstance } from 'fastify';

/** Cliente de teste que guarda o cookie de sessão como um navegador faria. */
export function criarCliente(app: FastifyInstance, opcoes: { app?: boolean } = {}) {
  let cookie = '';
  let token = '';
  const c = {
    get token() {
      return token;
    },
    set token(t: string) {
      token = t;
    },
    get cookie() {
      return cookie;
    },
    async req(metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown, extras: Record<string, string> = {}) {
      const r = await app.inject({
        method: metodo,
        url: `/api/v1${url}`,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(cookie ? { cookie } : {}),
          ...(opcoes.app ? { 'x-cliente': 'app', 'x-dispositivo': 'Celular de teste' } : {}),
          ...extras,
        },
        ...(body !== undefined ? { payload: body as object } : {}),
      });
      const setCookie = r.headers['set-cookie'];
      for (const linha of ([] as string[]).concat(setCookie ?? [])) {
        const [par] = linha.split(';');
        cookie = /=$/.test(par!) || /Max-Age=0|Expires=Thu, 01 Jan 1970/.test(linha) ? '' : par!;
      }
      const json = r.body && r.headers['content-type']?.toString().includes('json') ? JSON.parse(r.body) : null;
      if (json?.token) token = json.token;
      return { status: r.statusCode, json, headers: r.headers, raw: r.rawPayload };
    },
  };
  return c;
}

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

/** Corpo de um envio de arquivo (campo "arquivo"), como o navegador monta. */
export const multipart = (conteudo: Buffer, nome: string) => {
  const limite = '----teste';
  const corpo = Buffer.concat([
    Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="arquivo"; filename="${nome}"\r\nContent-Type: image/png\r\n\r\n`),
    conteudo,
    Buffer.from(`\r\n--${limite}--\r\n`),
  ]);
  return { corpo, tipo: `multipart/form-data; boundary=${limite}` };
};
