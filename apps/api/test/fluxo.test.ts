/**
 * Testes de integração. Precisam de um Postgres (use `pnpm db:up`).
 * Rodam com: pnpm --filter @orcamentoks/api test
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { criarApp } from '../src/app';
import { pool } from '../src/db';
import { aplicarMigracoes } from '../src/db/migrar';
import { caixaDeSaida } from '../src/lib/email';
import { criarCliente } from './ajuda';

let app: FastifyInstance;
const sufixo = Date.now();
const email = (nome: string) => `${nome}-${sufixo}@teste.com`;
const SENHA = 'senha-segura-1';

const tokenDoEmail = (para: string) => {
  const m = [...caixaDeSaida].reverse().find((e) => e.para === para);
  return m?.texto.match(/token=([\w-]+)/)?.[1];
};

async function cadastrar(nome: string, opcoes: { app?: boolean } = {}) {
  const c = criarCliente(app, opcoes);
  const r = await c.req('POST', '/auth/cadastro', { empresaNome: `Empresa ${nome}`, nome, email: email(nome), senha: SENHA });
  expect(r.status).toBe(201);
  return c;
}

beforeAll(async () => {
  await aplicarMigracoes();
  await aplicarMigracoes(); // de novo: precisa ser idempotente
  app = await criarApp();
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

describe('autenticação e sessões', () => {
  it('site: sessão em cookie httpOnly, sem token de renovação no corpo', async () => {
    const c = criarCliente(app);
    const r = await c.req('POST', '/auth/cadastro', { empresaNome: 'Web', nome: 'web', email: email('web'), senha: SENHA });
    expect(r.status).toBe(201);
    expect(r.json.tokenRenovacao).toBeUndefined();
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly/);
    expect(r.json.expiraEm).toBeGreaterThan(0);
    expect(r.json.usuario.emailVerificado).toBe(false);
  });

  it('renova com rotação; reuso de token antigo derruba a sessão', async () => {
    const c = await cadastrar('rot', { app: true });
    const login = await c.req('POST', '/auth/login', { email: email('rot'), senha: SENHA });
    const t1 = login.json.tokenRenovacao as string;
    expect(t1).toBeTruthy();

    const r1 = await c.req('POST', '/auth/renovar', { tokenRenovacao: t1 });
    expect(r1.status).toBe(200);
    const t2 = r1.json.tokenRenovacao as string;
    expect(t2).not.toBe(t1);

    // Reuso imediato (duas abas ao mesmo tempo): 409, sem derrubar
    const concorrente = await c.req('POST', '/auth/renovar', { tokenRenovacao: t1 });
    expect(concorrente.status).toBe(409);
    expect(concorrente.json.codigo).toBe('RENOVACAO_CONCORRENTE');
    expect((await c.req('GET', '/clientes')).status).toBe(200);

    // Reuso depois da janela de tolerância: tratado como roubo
    await pool.query(`UPDATE sessoes SET substituida_em = NOW() - INTERVAL '5 minutes' WHERE substituida_em IS NOT NULL`);
    expect((await c.req('POST', '/auth/renovar', { tokenRenovacao: t1 })).status).toBe(401);
    expect((await c.req('POST', '/auth/renovar', { tokenRenovacao: t2 })).status).toBe(401);
    expect((await c.req('GET', '/clientes')).status).toBe(401); // token de acesso também morre na hora
  });

  it('lista dispositivos, desconecta um e sai de todos', async () => {
    await cadastrar('disp');
    const celular = criarCliente(app, { app: true });
    await celular.req('POST', '/auth/login', { email: email('disp'), senha: SENHA });
    const pc = criarCliente(app);
    await pc.req('POST', '/auth/login', { email: email('disp'), senha: SENHA });

    const lista = await pc.req('GET', '/auth/sessoes');
    expect(lista.json.length).toBe(3);
    expect(lista.json[0].atual).toBe(true);
    const doCelular = lista.json.find((s: { dispositivo: string }) => s.dispositivo === 'Celular de teste');
    expect((await pc.req('DELETE', `/auth/sessoes/${doCelular.id}`)).status).toBe(204);
    expect((await celular.req('GET', '/clientes')).status).toBe(401);

    expect((await pc.req('POST', '/auth/sair-de-todos')).status).toBe(204);
    expect((await pc.req('GET', '/clientes')).status).toBe(401);
    expect((await pc.req('POST', '/auth/renovar')).status).toBe(204); // cookie apagado: sem sessão
  });

  it('site renova pelo cookie e sair apaga o cookie', async () => {
    const c = await cadastrar('cookie');
    const antes = c.cookie;
    const r = await c.req('POST', '/auth/renovar');
    expect(r.status).toBe(200);
    expect(c.cookie).not.toBe(antes);
    expect((await c.req('POST', '/auth/sair')).status).toBe(204);
    expect(c.cookie).toBe('');
  });

  it('recupera a senha por e-mail e desconecta todos os dispositivos', async () => {
    const c = await cadastrar('rec');
    expect((await c.req('POST', '/auth/esqueci-senha', { email: email('rec') })).status).toBe(204);
    expect((await c.req('POST', '/auth/esqueci-senha', { email: 'ninguem@teste.com' })).status).toBe(204);
    const token = tokenDoEmail(email('rec'));
    expect(token).toBeTruthy();

    const anon = criarCliente(app);
    expect((await anon.req('POST', '/auth/redefinir-senha', { token, senha: 'nova-senha-123' })).status).toBe(204);
    expect((await anon.req('POST', '/auth/redefinir-senha', { token, senha: 'outra-senha-123' })).status).toBe(400); // uso único
    expect((await c.req('GET', '/clientes')).status).toBe(401);
    expect((await anon.req('POST', '/auth/login', { email: email('rec'), senha: SENHA })).status).toBe(401);
    const novo = await anon.req('POST', '/auth/login', { email: email('rec'), senha: 'nova-senha-123' });
    expect(novo.status).toBe(200);
    expect(novo.json.usuario.emailVerificado).toBe(true);
  });

  it('confirma o e-mail pelo link', async () => {
    const c = await cadastrar('conf');
    const token = tokenDoEmail(email('conf'));
    expect((await c.req('POST', '/auth/confirmar-email', { token })).status).toBe(204);
    expect((await c.req('GET', '/auth/me')).json.usuario.emailVerificado).toBe(true);
  });
});

describe('logo', () => {
  const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64',
  );
  const multipart = (conteudo: Buffer, nome: string) => {
    const limite = '----teste';
    const corpo = Buffer.concat([
      Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="arquivo"; filename="${nome}"\r\nContent-Type: image/png\r\n\r\n`),
      conteudo,
      Buffer.from(`\r\n--${limite}--\r\n`),
    ]);
    return { corpo, tipo: `multipart/form-data; boundary=${limite}` };
  };

  it('envia, entrega com cache e recusa arquivo que não é imagem', async () => {
    const c = await cadastrar('logo');
    const enviar = async (dados: Buffer) => {
      const { corpo, tipo } = multipart(dados, 'logo.png');
      return app.inject({ method: 'PUT', url: '/api/v1/empresa/logo', headers: { authorization: `Bearer ${c.token}`, 'content-type': tipo }, payload: corpo });
    };
    const falso = await enviar(Buffer.from('<svg onload="alert(1)"></svg>'));
    expect(falso.statusCode).toBe(400);

    const r = await enviar(PNG);
    expect(r.statusCode).toBe(200);
    const caminho = JSON.parse(r.body).logo as string;
    expect(caminho).toMatch(/^\/arquivos\/empresas\/.+\.png$/);

    const arq = await app.inject({ method: 'GET', url: `/api/v1${caminho}` });
    expect(arq.statusCode).toBe(200);
    expect(arq.headers['content-type']).toBe('image/png');
    expect(arq.headers['cache-control']).toContain('immutable');
    expect(arq.rawPayload.equals(PNG)).toBe(true);

    expect((await c.req('DELETE', '/empresa/logo')).json.logo).toBeNull();
    expect((await app.inject({ method: 'GET', url: `/api/v1${caminho}` })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/arquivos/../../etc/passwd' })).statusCode).toBe(404);
  });
});

describe('orçamentos e estoque', () => {
  let a: ReturnType<typeof criarCliente>;
  let b: ReturnType<typeof criarCliente>;
  let itemId: string;
  let orcId: string;

  it('prepara empresas', async () => {
    a = await cadastrar('ana');
    b = await cadastrar('bia');
    const r = await a.req('POST', '/clientes', { cpfCnpj: '123', razaoSocial: 'X', endereco: '', telefone: '', email: '' });
    expect(r.status).toBe(400);
    expect(r.json.campos.cpfCnpj).toBeDefined();
  });

  it('cria item de estoque e orçamento com totais do servidor', async () => {
    itemId = (await a.req('POST', '/estoque', { nome: 'Rolamento', codigo: 'R1', unidade: 'UN', precoUnitario: 10, quantidadeEstoque: 5 })).json.id;
    const r = await a.req('POST', '/orcamentos', {
      data: '2026-12-15',
      validade: '',
      cliente: { cpfCnpj: '529.982.247-25', razaoSocial: 'João', endereco: 'Rua A', telefone: '', email: '' },
      salvarCliente: true,
      itens: [{ tipo: 'Manutenção', descricao: 'Troca', valorUnitario: 100, quantidade: 1, pecas: [{ nome: 'Rolamento', itemEstoqueId: itemId, valorUnitario: 10, quantidade: 4 }] }],
      descontoValor: 10,
      descontoTipo: 'PERCENTUAL',
      formaPagamento: 'PIX',
      observacoes: '',
    });
    expect(r.status).toBe(201);
    expect(r.json.numero).toBe(1000);
    expect(r.json.total).toBe(126);
    orcId = r.json.id;
  });

  it('isola empresas', async () => {
    expect((await b.req('GET', `/orcamentos/${orcId}`)).status).toBe(404);
    expect((await b.req('GET', '/clientes')).json.total).toBe(0);
    expect((await a.req('GET', '/orcamentos/nao-e-uuid')).status).toBe(404);
  });

  it('aprovar reserva, falta de estoque bloqueia, concluir dá baixa', async () => {
    expect((await a.req('PATCH', `/orcamentos/${orcId}/status`, { status: 'APROVADO' })).status).toBe(200);
    expect((await a.req('GET', `/estoque/${itemId}`)).json.quantidadeDisponivel).toBe(1);
    expect((await a.req('DELETE', `/orcamentos/${orcId}`)).status).toBe(409);
    const dup = await a.req('POST', `/orcamentos/${orcId}/duplicar`);
    expect(dup.json.numero).toBe(1001);
    expect((await a.req('PATCH', `/orcamentos/${dup.json.id}/status`, { status: 'APROVADO' })).status).toBe(409);
    expect((await a.req('PATCH', `/orcamentos/${orcId}/status`, { status: 'CONCLUIDO' })).status).toBe(200);
    const item = (await a.req('GET', `/estoque/${itemId}`)).json;
    expect([item.quantidadeEstoque, item.quantidadeReservada]).toEqual([1, 0]);
    const movs = (await a.req('GET', `/estoque/${itemId}/movimentacoes`)).json;
    expect(movs.map((m: { tipo: string }) => m.tipo)).toEqual(['BAIXA', 'RESERVA', 'AJUSTE']);
  });
});
