/** Serviços, campos e fotos do estoque e relatório técnico. Precisa de um Postgres, como fluxo.test.ts. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { CORES_PADRAO, RELATORIO_MAX_FOTOS } from '@orcamentoks/shared';
import { criarApp } from '../src/app';
import { pool } from '../src/db';
import { aplicarMigracoes } from '../src/db/migrar';
import { armazenamento } from '../src/lib/armazenamento';
import { PNG, criarCliente, multipart } from './ajuda';

type Cliente = ReturnType<typeof criarCliente>;
let app: FastifyInstance;
let a: Cliente;
let b: Cliente;

const enviar = async (c: Cliente, method: 'PUT' | 'POST', url: string, dados: Buffer = PNG) => {
  const { corpo, tipo } = multipart(dados, 'foto.png');
  const r = await app.inject({ method, url: `/api/v1${url}`, headers: { authorization: `Bearer ${c.token}`, 'content-type': tipo }, payload: corpo });
  return { status: r.statusCode, json: JSON.parse(r.body) };
};
const item = (extra: object = {}) => ({ descricao: 'Solda', valorUnitario: 50, quantidade: 1, pecas: [], ...extra });
const orcamento = (extra: object = {}) => ({
  data: '2026-12-20',
  validade: '',
  cliente: { cpfCnpj: '529.982.247-25', razaoSocial: 'João', endereco: '', telefone: '', email: '' },
  itens: [item()],
  descontoValor: 0,
  descontoTipo: 'VALOR',
  formaPagamento: '',
  observacoes: '',
  ...extra,
});
const peca = (extra: object = {}) => ({ nome: 'Rolamento', codigo: '', unidade: 'UN', precoUnitario: 10, quantidadeEstoque: 1, ...extra });

beforeAll(async () => {
  await aplicarMigracoes();
  app = await criarApp();
  const cadastrar = async (nome: string) => {
    const c = criarCliente(app);
    const r = await c.req('POST', '/auth/cadastro', { empresaNome: nome, nome, email: `${nome}-${Date.now()}@sr.teste.com`, senha: 'senha-segura-1' });
    expect(r.status).toBe(201);
    return c;
  };
  a = await cadastrar('sra');
  b = await cadastrar('srb');
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

describe('estoque', () => {
  it('guarda os campos novos e não os apaga quando o app antigo edita sem enviá-los', async () => {
    const i = (await a.req('POST', '/estoque', peca({ codigo: 'P1', codigoExterno: 'FAB-9', informacoes: 'Blindado' }))).json;
    expect(i).toMatchObject({ codigoExterno: 'FAB-9', informacoes: 'Blindado', foto: null });
    const ed = await a.req('PUT', `/estoque/${i.id}`, { nome: 'Novo nome', codigo: 'P1', unidade: 'UN', precoUnitario: 11 });
    expect(ed.json).toMatchObject({ nome: 'Novo nome', codigoExterno: 'FAB-9', informacoes: 'Blindado' });
    expect((await a.req('GET', '/estoque?busca=fab-9')).json.total).toBe(1);
  });

  it('código repetido: recusa na mesma empresa e aceita em outra', async () => {
    const rep = await a.req('POST', '/estoque', peca({ codigo: 'P1' }));
    expect(rep.status).toBe(409);
    expect(rep.json.campos.codigo).toBeDefined();
    expect((await b.req('POST', '/estoque', peca({ codigo: 'P1' }))).status).toBe(201);
  });

  it('código vazio: gera o próximo livre no cadastro e recusa na edição', async () => {
    const criar = async (codigo = '') => (await a.req('POST', '/estoque', peca({ codigo }))).json;
    const p1 = await criar();
    expect(p1.codigo).toBe('PC-0001');
    await criar('PC-0002'); // digitado à mão: o gerador pula
    expect((await criar()).codigo).toBe('PC-0003');
    expect((await b.req('POST', '/estoque', peca())).json.codigo).toBe('PC-0001'); // cada empresa tem a sua sequência
    const juntos = await Promise.all([criar(), criar(), criar()]);
    expect(new Set(juntos.map((i) => i.codigo)).size).toBe(3);
    const ed = await a.req('PUT', `/estoque/${p1.id}`, peca());
    expect(ed.status).toBe(400);
    expect(ed.json.campos.codigo).toBeDefined();
  });

  it('foto: envia, troca (apaga a antiga), remove e isola empresas', async () => {
    const { id } = (await a.req('POST', '/estoque', peca())).json;
    expect((await enviar(b, 'PUT', `/estoque/${id}/foto`)).status).toBe(404);
    expect((await enviar(a, 'PUT', `/estoque/${id}/foto`, Buffer.from('<svg/>'))).status).toBe(400);
    expect((await enviar(a, 'PUT', `/estoque/${id}/foto`, Buffer.alloc(5 * 1024 * 1024 + 1))).status).toBe(413);
    // Maior que o limite de JSON (1 MB), dentro do limite de foto
    const f1 = await enviar(a, 'PUT', `/estoque/${id}/foto`, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]));
    expect(f1.status).toBe(200);
    expect((await app.inject(`/api/v1${f1.json.foto}`)).statusCode).toBe(200);
    const f2 = await enviar(a, 'PUT', `/estoque/${id}/foto`);
    expect((await app.inject(`/api/v1${f1.json.foto}`)).statusCode).toBe(404);
    expect((await app.inject(`/api/v1${f2.json.foto}`)).statusCode).toBe(200);
    expect((await a.req('DELETE', `/estoque/${id}/foto`)).status).toBe(204);
    expect((await a.req('GET', `/estoque/${id}`)).json.foto).toBeNull();
    expect((await app.inject(`/api/v1${f2.json.foto}`)).statusCode).toBe(404);

    const f3 = await enviar(a, 'PUT', `/estoque/${id}/foto`);
    expect((await a.req('DELETE', `/estoque/${id}`)).status).toBe(204);
    expect((await app.inject(`/api/v1${f3.json.foto}`)).statusCode).toBe(404);
  });
});

describe('serviços', () => {
  it('cadastra, busca, edita e isola empresas', async () => {
    const s = await a.req('POST', '/servicos', { nome: 'Solda MIG', codigo: 'S1', codigoExterno: '', precoBase: 80 });
    expect(s.status).toBe(201);
    expect((await a.req('POST', '/servicos', { nome: 'Outro', codigo: 'S1', codigoExterno: '', precoBase: 1 })).status).toBe(409);
    expect((await a.req('GET', '/servicos?busca=mig')).json.dados[0].precoBase).toBe(80);
    expect((await b.req('GET', '/servicos')).json.total).toBe(0);
    expect((await a.req('GET', `/servicos/${s.json.id}`)).json.nome).toBe('Solda MIG');
    expect((await b.req('GET', `/servicos/${s.json.id}`)).status).toBe(404);
    const dados = { nome: 'Solda TIG', codigo: 'S1', codigoExterno: '', precoBase: 90 };
    expect((await b.req('PUT', `/servicos/${s.json.id}`, dados)).status).toBe(404);
    expect((await b.req('DELETE', `/servicos/${s.json.id}`)).status).toBe(404);
    expect((await a.req('PUT', `/servicos/${s.json.id}`, dados)).json.nome).toBe('Solda TIG');
  });

  it('orçamento copia os códigos do catálogo e do estoque, e os mantém depois de excluir o cadastro', async () => {
    const s = (await a.req('POST', '/servicos', { nome: 'Usinagem', codigo: '', codigoExterno: 'EXT-S', precoBase: 70 })).json;
    expect(s.codigo).toMatch(/^SV-\d{4}$/);
    expect((await a.req('PUT', `/servicos/${s.id}`, { nome: 'Usinagem', codigo: ' ', codigoExterno: '', precoBase: 70 })).status).toBe(400);
    const p = (await a.req('POST', '/estoque', peca({ codigo: 'EIXO-1', codigoExterno: 'EXT-P' }))).json;
    const pecas = [
      { nome: 'Eixo', itemEstoqueId: p.id, valorUnitario: 10, quantidade: 1 },
      { nome: 'Avulsa', valorUnitario: 1, quantidade: 1 },
    ];
    const o = (await a.req('POST', '/orcamentos', orcamento({ itens: [item({ servicoId: s.id, tipo: 'app antigo', pecas })] }))).json;
    const esperado = { codigo: s.codigo, codigoExterno: 'EXT-S', pecas: [{ codigo: 'EIXO-1', codigoExterno: 'EXT-P' }, { codigo: '', codigoExterno: '' }] };
    expect(o.itens[0]).toMatchObject(esperado);
    expect(o.itens[0].tipo).toBeUndefined();
    expect((await a.req('POST', `/orcamentos/${o.id}/duplicar`)).json.itens[0]).toMatchObject(esperado);

    await a.req('DELETE', `/servicos/${s.id}`);
    await a.req('DELETE', `/estoque/${p.id}`);
    const depois = (await a.req('GET', `/orcamentos/${o.id}`)).json;
    expect(depois.itens[0]).toMatchObject(esperado);
    // Reabrir e salvar no editor também não perde os códigos
    expect((await a.req('PUT', `/orcamentos/${o.id}`, orcamento({ itens: depois.itens }))).json.itens[0]).toMatchObject(esperado);
  });

  it('códigos digitados valem no orçamento, e o código que existe no estoque vincula a peça', async () => {
    const s = (await a.req('POST', '/servicos', { nome: 'Torno', codigo: 'TOR-1', codigoExterno: '', precoBase: 70 })).json;
    const p1 = (await a.req('POST', '/estoque', peca({ codigo: 'DIG-1' }))).json;
    const p2 = (await a.req('POST', '/estoque', peca({ codigo: 'DIG-2' }))).json;
    await b.req('POST', '/estoque', peca({ codigo: 'SO-NA-B' }));
    const linha = (extra: object) => ({ nome: 'P', valorUnitario: 1, quantidade: 1, ...extra });
    const o = await a.req('POST', '/orcamentos', orcamento({
      itens: [item({
        servicoId: s.id, codigo: 'CLI-9', codigoExterno: 'PED-1',
        pecas: [
          linha({ codigo: 'DIG-1', codigoExterno: 'FORN-7' }),
          linha({ itemEstoqueId: p1.id, codigo: 'DIG-2' }), // trocou o código: vale o produto do código
          linha({ itemEstoqueId: p1.id, codigo: 'OUTRO', codigoExterno: 'X' }), // código do cliente: mantém o vínculo
          linha({ codigo: 'SO-NA-B' }),
        ],
      })],
    }));
    expect(o.status).toBe(201);
    expect(o.json.itens[0]).toMatchObject({
      servicoId: s.id, codigo: 'CLI-9', codigoExterno: 'PED-1',
      pecas: [
        { itemEstoqueId: p1.id, codigo: 'DIG-1', codigoExterno: 'FORN-7' },
        { itemEstoqueId: p2.id, codigo: 'DIG-2' },
        { itemEstoqueId: p1.id, codigo: 'OUTRO', codigoExterno: 'X' },
        { itemEstoqueId: null, codigo: 'SO-NA-B' },
      ],
    });
    expect((await a.req('GET', '/estoque?codigo=DIG-1')).json).toMatchObject({ total: 1, dados: [{ id: p1.id }] });
  });

  it('aprova e conclui acima do estoque, avisando a falta e deixando a quantidade negativa', async () => {
    const p = (await a.req('POST', '/estoque', peca({ codigo: 'FALTA-1', quantidadeEstoque: 3 }))).json;
    const linha = (quantidade: number) => ({ nome: 'P', codigo: 'FALTA-1', valorUnitario: 1, quantidade });
    const o = (await a.req('POST', '/orcamentos', orcamento({ itens: [item({ pecas: [linha(2)] }), item({ pecas: [linha(3)] })] }))).json;
    const faltas = async () => (await a.req('GET', `/orcamentos/${o.id}/faltas`)).json;
    const falta = { permitirSemEstoque: true, itens: [{ itemEstoqueId: p.id, necessario: 5, disponivel: 3 }] };
    const saldo = async () => {
      const i = (await a.req('GET', `/estoque/${p.id}`)).json;
      return [i.quantidadeEstoque, i.quantidadeReservada, i.quantidadeDisponivel];
    };
    const ajuste = async (delta: number) => (await a.req('POST', `/estoque/${p.id}/ajuste`, { delta, motivo: '' })).status;
    const status = async (s: string) => (await a.req('PATCH', `/orcamentos/${o.id}/status`, { status: s })).status;

    expect((await b.req('GET', `/orcamentos/${o.id}/faltas`)).status).toBe(404);
    expect(await faltas()).toMatchObject(falta);
    expect(await status('APROVADO')).toBe(200);
    expect(await saldo()).toEqual([3, 5, -2]);
    expect(await faltas()).toMatchObject(falta);
    expect(await status('ENVIADO')).toBe(200);
    expect(await saldo()).toEqual([3, 0, 3]);
    expect(await status('APROVADO')).toBe(200);
    expect(await ajuste(1)).toBe(200); // entrada parcial, ainda abaixo do reservado
    expect(await ajuste(-5)).toBe(400);
    expect(await status('CONCLUIDO')).toBe(200);
    expect(await saldo()).toEqual([-1, 0, -1]);
    expect((await faltas()).itens).toEqual([]);
    expect(await ajuste(1)).toBe(200);
    expect(await saldo()).toEqual([0, 0, 0]);
  });

  it('orçamento guarda o vínculo, e excluir o serviço não altera o item', async () => {
    const s = (await a.req('POST', '/servicos', { nome: 'Pintura', codigo: '', codigoExterno: '', precoBase: 50 })).json;
    expect((await b.req('POST', '/orcamentos', orcamento({ itens: [item({ servicoId: s.id })] }))).status).toBe(400);
    const o = await a.req('POST', '/orcamentos', orcamento({ codigoCliente: 'Pedido 4501\nRequisição RC-88\nPedido 4502', itens: [item({ servicoId: s.id })] }));
    expect(o.status).toBe(201);
    expect(o.json).toMatchObject({ codigoCliente: 'Pedido 4501\nRequisição RC-88\nPedido 4502', itens: [{ servicoId: s.id }] });

    const ed = await a.req('PUT', `/orcamentos/${o.json.id}`, orcamento({ itens: [item({ servicoId: s.id })] }));
    expect(ed.json.codigoCliente).toBe('Pedido 4501\nRequisição RC-88\nPedido 4502'); // não enviado: mantém
    const dup = await a.req('POST', `/orcamentos/${o.json.id}/duplicar`);
    expect(dup.json.itens[0].servicoId).toBe(s.id);

    expect((await a.req('DELETE', `/servicos/${s.id}`)).status).toBe(204);
    const depois = (await a.req('GET', `/orcamentos/${o.json.id}`)).json;
    expect(depois.itens[0]).toMatchObject({ servicoId: null, descricao: 'Solda', valorUnitario: 50 });
  });
});

describe('relatório técnico', () => {
  it('texto, fotos, legenda, ordem e acesso', async () => {
    const o = (await a.req('POST', '/orcamentos', orcamento())).json;
    const url = `/orcamentos/${o.id}/relatorio`;
    expect((await a.req('GET', url)).json).toEqual({ descricao: '', fotos: [], atualizadoEm: null });
    expect((await b.req('GET', url)).status).toBe(404);
    expect((await b.req('PUT', url, { descricao: 'x' })).status).toBe(404);
    expect((await enviar(b, 'POST', `${url}/fotos`)).status).toBe(404);

    expect((await a.req('PUT', url, { descricao: 'Eixo gasto' })).json.descricao).toBe('Eixo gasto');
    await enviar(a, 'POST', `${url}/fotos`);
    const r = await enviar(a, 'POST', `${url}/fotos`);
    expect(r.status).toBe(201);
    expect(r.json.descricao).toBe('Eixo gasto'); // enviar foto não mexe no texto
    const [f1, f2] = r.json.fotos;

    expect((await a.req('PATCH', `${url}/fotos/${f1.id}`, { legenda: 'Antes' })).json.fotos[0].legenda).toBe('Antes');
    expect((await a.req('PUT', `${url}/fotos/ordem`, { ids: [f2.id, f1.id] })).json.fotos.map((f: { id: string }) => f.id)).toEqual([f2.id, f1.id]);
    expect((await a.req('PUT', `${url}/fotos/ordem`, { ids: [f2.id, f2.id] })).status).toBe(409);

    const img = await a.req('GET', f1.arquivo);
    expect(img.status).toBe(200);
    expect(img.raw.equals(PNG)).toBe(true);
    expect((await b.req('GET', f1.arquivo)).status).toBe(404);
    expect((await app.inject(`/api/v1${f1.arquivo}`)).statusCode).toBe(401);

    // A foto não sai pela rota pública, nem conhecendo a chave; excluir o orçamento apaga os arquivos
    const { rows } = await pool.query('select chave from relatorio_fotos where id = any($1::uuid[])', [[f1.id, f2.id]]);
    expect((await app.inject(`/api/v1/arquivos/${rows[0].chave}`)).statusCode).toBe(404);
    expect((await a.req('DELETE', `${url}/fotos/${f1.id}`)).status).toBe(204);
    expect((await a.req('GET', url)).json.fotos).toHaveLength(1);
    expect((await a.req('DELETE', `/orcamentos/${o.id}`)).status).toBe(204);
    for (const { chave } of rows) expect(await armazenamento.ler(chave)).toBeNull();
  });

  it('continua editável com o orçamento aprovado, não vai para a cópia e limita as fotos', async () => {
    const o = (await a.req('POST', '/orcamentos', orcamento())).json;
    const url = `/orcamentos/${o.id}/relatorio`;
    expect((await a.req('PATCH', `/orcamentos/${o.id}/status`, { status: 'APROVADO' })).status).toBe(200);
    expect((await a.req('PUT', url, { descricao: 'Feito' })).status).toBe(200);
    const dup = (await a.req('POST', `/orcamentos/${o.id}/duplicar`)).json;
    expect((await a.req('GET', `/orcamentos/${dup.id}/relatorio`)).json.descricao).toBe('');

    // Envios simultâneos não passam do limite nem repetem a ordem
    const rs = await Promise.all(Array.from({ length: RELATORIO_MAX_FOTOS + 2 }, () => enviar(a, 'POST', `${url}/fotos`)));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(RELATORIO_MAX_FOTOS);
    expect(rs.filter((r) => r.status === 409)).toHaveLength(2);
    const { rows } = await pool.query(
      'select count(distinct f.ordem)::int n from relatorio_fotos f join relatorios_tecnicos r on r.id = f.relatorio_id where r.orcamento_id = $1',
      [o.id],
    );
    expect(rows[0].n).toBe(RELATORIO_MAX_FOTOS);
  });
});

describe('PDF', () => {
  const paginas = (raw: Buffer) => raw.toString('latin1').match(/\/Type \/Page\b/g)?.length;

  it('orçamento: gera o arquivo com nome, quebra em páginas e isola empresas', async () => {
    const curto = (await a.req('POST', '/orcamentos', orcamento())).json;
    const r = await a.req('GET', `/orcamentos/${curto.id}/pdf`);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.headers['content-disposition']).toBe(`inline; filename="orcamento-${curto.numero}.pdf"`);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.raw.subarray(0, 5).toString()).toBe('%PDF-');
    expect(paginas(r.raw)).toBe(1);

    const longo = (await a.req('POST', '/orcamentos', orcamento({ itens: Array.from({ length: 60 }, () => item()), observacoes: 'Linha\n'.repeat(120) }))).json;
    expect(paginas((await a.req('GET', `/orcamentos/${longo.id}/pdf`)).raw)).toBeGreaterThan(3);

    expect((await b.req('GET', `/orcamentos/${curto.id}/pdf`)).status).toBe(404);
    expect((await app.inject(`/api/v1/orcamentos/${curto.id}/pdf`)).statusCode).toBe(401);
  });

  it('cores: vêm com o padrão, mudam só na empresa e recusam valor inválido', async () => {
    expect((await a.req('GET', '/empresa')).json).toMatchObject(CORES_PADRAO);
    const o = (await a.req('POST', '/orcamentos', orcamento({ codigoCliente: 'Pedido 45' }))).json;
    const url = `/orcamentos/${o.id}/pdf`;
    const novas = { corDestaque: '#1F7A4A', corAdicionais: '#6b2fa0' };
    const r = await a.req('PUT', '/empresa/cores', novas);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ nome: 'sra', corDestaque: '#1f7a4a', corAdicionais: '#6b2fa0' });
    expect((await a.req('GET', url)).status).toBe(200);
    // Salvar os dados da empresa não mexe nas cores
    await a.req('PUT', '/empresa', { ...r.json, corDestaque: '#000000' });
    expect((await a.req('GET', '/empresa')).json.corDestaque).toBe('#1f7a4a');
    expect((await b.req('GET', '/empresa')).json).toMatchObject(CORES_PADRAO);
    for (const ruim of ['red', '#fff', '']) expect((await a.req('PUT', '/empresa/cores', { ...novas, corDestaque: ruim })).status).toBe(400);
    expect((await app.inject({ method: 'PUT', url: '/api/v1/empresa/cores', payload: novas })).statusCode).toBe(401);
  });

  it('relatório: sai vazio ou com fotos, e avisa quando falta uma foto', async () => {
    const o = (await a.req('POST', '/orcamentos', orcamento())).json;
    const url = `/orcamentos/${o.id}/relatorio`;
    expect((await a.req('GET', `${url}/pdf`)).status).toBe(200);
    const foto = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#2340a0' } }).webp().toBuffer();
    expect((await enviar(a, 'POST', `${url}/fotos`, foto)).status).toBe(201);
    const r = await a.req('GET', `${url}/pdf`);
    expect(r.status).toBe(200);
    expect(r.headers['content-disposition']).toContain(`relatorio-tecnico-${o.numero}.pdf`);
    expect(r.raw.toString('latin1')).toContain('/Subtype /Image');
    expect((await b.req('GET', `${url}/pdf`)).status).toBe(404);

    const { rows } = await pool.query('select f.chave from relatorio_fotos f join relatorios_tecnicos r on r.id = f.relatorio_id where r.orcamento_id = $1', [o.id]);
    await armazenamento.salvar(rows[0].chave, Buffer.from('estragada'), 'image/webp');
    expect((await a.req('GET', `${url}/pdf`)).json.erro).toContain('foto 1');
    await armazenamento.remover(rows[0].chave);
    expect((await a.req('GET', `${url}/pdf`)).status).toBe(409);
  });
});
