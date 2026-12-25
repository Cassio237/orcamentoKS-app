/** Importação de peças e serviços por planilha. Precisa de um Postgres, como fluxo.test.ts. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { strToU8, zipSync } from 'fflate';
import { criarApp } from '../src/app';
import { pool } from '../src/db';
import { aplicarMigracoes } from '../src/db/migrar';
import { lerNumero } from '../src/lib/planilha';
import { criarCliente, multipart } from './ajuda';

type Cliente = ReturnType<typeof criarCliente>;
let app: FastifyInstance;
let a: Cliente;
let b: Cliente;

const enviar = async (c: Cliente, rota: string, dados: Buffer | string) => {
  const { corpo, tipo } = multipart(Buffer.from(dados as string), 'planilha.csv');
  const r = await app.inject({ method: 'POST', url: `/api/v1${rota}`, headers: { authorization: `Bearer ${c.token}`, 'content-type': tipo }, payload: corpo });
  return { status: r.statusCode, json: JSON.parse(r.body) };
};
const listar = async (c: Cliente, rota: string) => (await c.req('GET', `${rota}?porPagina=100`)).json;

/** O menor .xlsx válido, com uma aba. */
function xlsx(linhas: (string | number)[][]) {
  const celula = (v: string | number, c: number, l: number) => {
    const ref = `${String.fromCharCode(65 + c)}${l + 1}`;
    return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`;
  };
  const ns = 'http://schemas.openxmlformats.org';
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return Buffer.from(zipSync({
    '[Content_Types].xml': strToU8(`${cab}<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    '_rels/.rels': strToU8(`${cab}<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`${cab}<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${cab}<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(`${cab}<worksheet xmlns="${ns}/spreadsheetml/2006/main"><sheetData>${linhas.map((l, i) => `<row r="${i + 1}">${l.map((v, c) => celula(v, c, i)).join('')}</row>`).join('')}</sheetData></worksheet>`),
  }));
}

beforeAll(async () => {
  await aplicarMigracoes();
  app = await criarApp();
  const cadastrar = async (nome: string) => {
    const c = criarCliente(app);
    expect((await c.req('POST', '/auth/cadastro', { empresaNome: nome, nome, email: `${nome}-${Date.now()}@imp.teste.com`, senha: 'senha-segura-1' })).status).toBe(201);
    return c;
  };
  a = await cadastrar('impa');
  b = await cadastrar('impb');
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

describe('importar planilha', () => {
  it('entende os formatos de preço', () => {
    const casos: [unknown, number | null][] = [
      ['R$ 1.234,56', 1234.56], ['1,234.56', 1234.56], ['12,5', 12.5], ['12.5', 12.5], ['1.234', 1234], ['0.125', 0.13], ['1.234.567', 1234567],
      [10.555, 10.56], ['0', 0], ['-5', -5], ['', null], ['abc', null], ['1,2,3', null], [null, null], ['10 un', null],
    ];
    for (const [entrada, esperado] of casos) expect(lerNumero(entrada), String(entrada)).toBe(esperado);
  });

  it('peças: CSV do Excel em português; confere sem gravar, cadastra e depois atualiza', async () => {
    const existente = (await a.req('POST', '/estoque', { nome: 'Antigo', codigo: 'PC-0002', codigoExterno: 'fab-2', unidade: 'KG', precoUnitario: 1, quantidadeEstoque: 7 })).json;
    // Windows-1252, com título antes do cabeçalho, colunas fora de ordem e polegadas sem escapar
    const csv = Buffer.from('Tabela 2026;;\r\nDescrição;Preço (R$);Código\r\nRetenção 1/2";1.234,50;FAB-1\r\nGaxeta;8,00;FAB-2\r\n;;\r\nSem código;3;\r\n', 'latin1');
    const previa = await enviar(a, '/estoque/importar?simular=1', csv);
    expect(previa.json).toMatchObject({ simulacao: true, criados: 2, atualizados: 1, iguais: 0, totalErros: 0 });
    expect((await listar(a, '/estoque')).total).toBe(1);

    expect((await enviar(a, '/estoque/importar', csv)).json).toMatchObject({ simulacao: false, criados: 2, atualizados: 1 });
    const { dados } = await listar(a, '/estoque');
    expect(dados).toHaveLength(3);
    const novo = dados.find((d: { codigoExterno: string }) => d.codigoExterno === 'FAB-1');
    expect(novo).toMatchObject({ nome: 'Retenção 1/2"', precoUnitario: 1234.5, quantidadeEstoque: 0, unidade: 'UN' });
    // Código interno gerado sem bater no PC-0002, que já existia
    expect(new Set(dados.map((d: { codigo: string }) => d.codigo)).size).toBe(3);
    expect(dados.find((d: { id: string }) => d.id === existente.id)).toMatchObject({ nome: 'Gaxeta', precoUnitario: 8, codigo: 'PC-0002', unidade: 'KG', quantidadeEstoque: 7 });

    expect((await enviar(a, '/estoque/importar', csv)).json).toMatchObject({ criados: 0, atualizados: 0, iguais: 3 });
    expect((await listar(b, '/estoque')).total).toBe(0);
  });

  it('serviços: XLSX, com código numérico; as linhas com problema ficam de fora e são apontadas', async () => {
    const arquivo = xlsx([['Código', 'Descrição', 'Preço'], [7891234567890, 'Solda', 150.5], ['S-2', '', 10], ['S-3', 'Pintura', 'a combinar'], ['7891234567890', 'Outra', 1], ['S-4', 'x'.repeat(161), 1], ['S-5', 'Frete', -1]]);
    const r = await enviar(a, '/servicos/importar', arquivo);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ criados: 1, totalErros: 5 });
    expect(r.json.erros.map((e: { linha: number }) => e.linha)).toEqual([3, 4, 5, 6, 7]);
    expect(r.json.erros[2].mensagem).toContain('linha 2');
    expect((await listar(a, '/servicos')).dados).toMatchObject([{ nome: 'Solda', codigoExterno: '7891234567890', precoBase: 150.5, codigo: 'SV-0001' }]);
  });

  it('peças: a quantidade opcional vira o saldo e fica no histórico', async () => {
    const importar = (csv: string, simular = false) => enviar(b, `/estoque/importar${simular ? '?simular=1' : ''}`, csv);
    const q1 = async () => (await listar(b, '/estoque')).dados.find((d: { codigoExterno: string }) => d.codigoExterno === 'Q1');
    const cab = 'código;descrição;preço;Qtde\n';
    const r = await importar(`${cab}Q1;Correia;5;1.000,5\nQ2;Polia;5;\nQ3;Eixo;5;dez\nQ4;Mola;5;-1`);
    expect(r.json).toMatchObject({ criados: 2, temQuantidade: true, quantidadesAlteradas: 0, totalErros: 2 });
    expect(await q1()).toMatchObject({ quantidadeEstoque: 1000.5 });

    expect((await importar(`${cab}Q1;Correia;5;12,125`, true)).json).toMatchObject({ atualizados: 1, quantidadesAlteradas: 1 });
    expect(await q1()).toMatchObject({ quantidadeEstoque: 1000.5 });
    await importar(`${cab}Q1;Correia;5;12,125`);
    const item = await q1();
    expect(item).toMatchObject({ quantidadeEstoque: 12.125 });
    expect((await importar(`${cab}Q1;Correia;5;12,125`)).json).toMatchObject({ iguais: 1, atualizados: 0 });

    // Célula vazia ou planilha sem a coluna: o saldo fica como está
    await importar(`${cab}Q1;Correia nova;6;`);
    expect((await importar('código;descrição;preço\nQ1;Correia nova;7')).json.temQuantidade).toBe(false);
    expect(await q1()).toMatchObject({ nome: 'Correia nova', precoUnitario: 7, quantidadeEstoque: 12.125 });
    const movs = (await b.req('GET', `/estoque/${item.id}/movimentacoes`)).json;
    expect(movs.map((m: { quantidade: number }) => m.quantidade).sort((x: number, y: number) => x - y)).toEqual([-988.375, 1000.5]);

    // Com o bloqueio de falta de estoque ligado, não passa do que está reservado
    const empresa = (await b.req('GET', '/empresa')).json;
    await b.req('PUT', '/empresa', { ...empresa, permitirSemEstoque: false });
    await pool.query('update itens_estoque set quantidade_reservada = 3 where id = $1', [item.id]);
    expect((await importar(`${cab}Q1;Correia nova;7;2`)).json).toMatchObject({ atualizados: 0, totalErros: 1 });
    expect((await importar(`${cab}Q1;Correia nova;7;3`)).json).toMatchObject({ atualizados: 1, totalErros: 0 });
    await pool.query('delete from itens_estoque where empresa_id = $1', [empresa.id]);
  });

  it('não adivinha quando há dois cadastros com o mesmo código externo', async () => {
    for (const nome of ['X1', 'X2']) await b.req('POST', '/servicos', { nome, codigo: '', codigoExterno: 'DUP', precoBase: 1 });
    expect((await enviar(b, '/servicos/importar', 'codigo,descricao,preco\nDUP,Novo nome,5\n7.89E+12,Longo,5')).json).toMatchObject({ criados: 0, atualizados: 0, totalErros: 2 });
  });

  it('recusa com mensagem clara o que não dá para ler', async () => {
    const erro = async (dados: Buffer | string) => {
      const r = await enviar(b, '/estoque/importar', dados);
      expect(r.status).toBe(400);
      return r.json.erro;
    };
    expect(await erro('código;descrição\n1;A')).toBe('Falta a coluna: preço. O cabeçalho do arquivo tem: código, descrição.');
    expect(await erro('Descrição;Fornecedor;Qtd\nA;B;1')).toBe('Faltam as colunas: código e preço. O cabeçalho do arquivo tem: Descrição, Fornecedor, Qtd.');
    expect(await erro('código;descrição;preço\n')).toContain('só tem o cabeçalho');
    expect(await erro('')).toContain('cabeçalho');
    expect(await erro(Buffer.from('d0cf11e0a1b11ae1', 'hex'))).toContain('.xls');
    expect(await erro(Buffer.from('PK\x03\x04quebrado'))).toContain('abrir a planilha');
    expect(await erro(`código;descrição;preço\n${'1;A;1\n'.repeat(5001)}`)).toContain('5000');
    expect((await app.inject({ method: 'POST', url: '/api/v1/estoque/importar' })).statusCode).toBe(401);
  });

  it('recusa um arquivo compactado que se expande demais', async () => {
    const r = await enviar(b, '/estoque/importar', Buffer.from(zipSync({ 'xl/worksheets/sheet1.xml': new Uint8Array(70 * 1024 * 1024) })));
    expect(r.status).toBe(413);
  });

  it('5000 linhas, e duas importações juntas não duplicam', async () => {
    const csv = `código;descrição;preço\n${Array.from({ length: 5000 }, (_, i) => `L${i};Peça ${i};${i},10`).join('\n')}`;
    const [r1, r2] = await Promise.all([enviar(b, '/estoque/importar', csv), enviar(b, '/estoque/importar', csv)]);
    expect([r1.json.criados, r2.json.criados].sort()).toEqual([0, 5000]);
    expect((await listar(b, '/estoque')).total).toBe(5000);
    expect((await enviar(b, '/estoque/importar', csv.replaceAll(',10', ',20'))).json).toMatchObject({ criados: 0, atualizados: 5000 });
  }, 30_000);
});
