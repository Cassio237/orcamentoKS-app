import type { FastifyInstance } from 'fastify';
import { and, asc, count, desc, eq, ilike, inArray, lte, or, sql, sum, type SQL } from 'drizzle-orm';
import {
  STATUS_BLOQUEADOS,
  STATUS_ORCAMENTO,
  TRANSICOES,
  calcularOrcamento,
  orcamentoListaQuerySchema,
  orcamentoSchema,
  somenteDigitos,
  statusSchema,
  totalItem,
  totalLinha,
  type Resumo,
} from '@orcamentoks/shared';
import type { z } from 'zod';
import { db, type Tx } from '../db';
import { clientes, empresas, itensEstoque, orcamentoItens, orcamentoPecas, orcamentos, relatorioFotos, relatoriosTecnicos, servicoEstoque } from '../db/schema';
import { AppError, conflito, naoEncontrado } from '../lib/erros';
import { movimentarEstoqueDoOrcamento } from '../lib/estoque';
import { removerArquivos } from '../lib/imagens';
import { orcamentoDto, orcamentoResumoDto, type OrcamentoCompleto } from '../lib/serializar';
import { escaparLike } from '../lib/util';

type DadosOrcamento = z.output<typeof orcamentoSchema>;
type Itens = { servicoId?: string | null; tipo: string; descricao: string; valorUnitario: number; quantidade: number; pecas: { nome: string; itemEstoqueId?: string | null; valorUnitario: number; quantidade: number }[] }[];

const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const somarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

async function buscarCompleto(exec: Tx | typeof db, id: string, empresaId: string): Promise<OrcamentoCompleto> {
  const o = await exec.query.orcamentos.findFirst({
    where: and(eq(orcamentos.id, id), eq(orcamentos.empresaId, empresaId)),
    with: {
      itens: { orderBy: asc(orcamentoItens.ordem), with: { pecas: { orderBy: asc(orcamentoPecas.ordem) } } },
      criadoPor: { columns: { nome: true } },
    },
  });
  if (!o) throw naoEncontrado('Orçamento');
  return o;
}

async function proximoNumero(tx: Tx, empresaId: string) {
  const [e] = await tx
    .update(empresas)
    .set({ proximoNumero: sql`${empresas.proximoNumero} + 1` })
    .where(eq(empresas.id, empresaId))
    .returning({ proximo: empresas.proximoNumero });
  return e!.proximo - 1;
}

/** Grava itens e peças de um orçamento, recalculando os totais no servidor. */
async function inserirItens(tx: Tx, orcamentoId: string, itens: Itens) {
  for (const [ordem, item] of itens.entries()) {
    const [novo] = await tx
      .insert(orcamentoItens)
      .values({
        orcamentoId,
        ordem,
        servicoId: item.servicoId || null,
        tipo: item.tipo,
        descricao: item.descricao,
        valorUnitario: item.valorUnitario,
        quantidade: item.quantidade,
        valorTotal: totalItem(item),
      })
      .returning({ id: orcamentoItens.id });
    if (item.pecas.length) {
      await tx.insert(orcamentoPecas).values(
        item.pecas.map((p, ordemPeca) => ({
          itemId: novo!.id,
          ordem: ordemPeca,
          nome: p.nome,
          itemEstoqueId: p.itemEstoqueId || null,
          valorUnitario: p.valorUnitario,
          quantidade: p.quantidade,
          valorTotal: totalLinha(p),
        })),
      );
    }
  }
}

/** Valida vínculos (cliente e estoque pertencem à empresa) e monta os campos do cabeçalho. */
async function prepararCampos(tx: Tx, empresaId: string, dados: DadosOrcamento) {
  const idsEstoque = [...new Set(dados.itens.flatMap((i) => i.pecas.map((p) => p.itemEstoqueId).filter((x): x is string => !!x)))];
  if (idsEstoque.length) {
    const [{ n }] = (await tx
      .select({ n: count() })
      .from(itensEstoque)
      .where(and(eq(itensEstoque.empresaId, empresaId), inArray(itensEstoque.id, idsEstoque)))) as [{ n: number }];
    if (n !== idsEstoque.length) throw new AppError(400, 'Peça vinculada a um item de estoque inválido');
  }

  const idsServico = [...new Set(dados.itens.map((i) => i.servicoId).filter((x): x is string => !!x))];
  if (idsServico.length) {
    const n = await tx.$count(servicoEstoque, and(eq(servicoEstoque.empresaId, empresaId), inArray(servicoEstoque.id, idsServico)));
    if (n !== idsServico.length) throw new AppError(400, 'Item vinculado a um serviço inválido ou excluído do catálogo');
  }

  const dadosCliente = { ...dados.cliente, email: dados.cliente.email ?? '' };
  let clienteId: string | null = null;
  if (dados.clienteId) {
    const [c] = await tx
      .select({ id: clientes.id })
      .from(clientes)
      .where(and(eq(clientes.id, dados.clienteId), eq(clientes.empresaId, empresaId)));
    clienteId = c?.id ?? null;
  }
  if (!clienteId && dados.salvarCliente) {
    const [c] = await tx
      .insert(clientes)
      .values({ ...dadosCliente, empresaId })
      .onConflictDoUpdate({ target: [clientes.empresaId, clientes.cpfCnpj], set: dadosCliente })
      .returning({ id: clientes.id });
    clienteId = c!.id;
  }

  const totais = calcularOrcamento(dados.itens, dados.descontoValor, dados.descontoTipo);
  return {
    data: dados.data,
    validade: dados.validade || null,
    clienteId,
    clienteCpfCnpj: dadosCliente.cpfCnpj,
    clienteRazaoSocial: dadosCliente.razaoSocial,
    clienteEndereco: dadosCliente.endereco,
    clienteTelefone: dadosCliente.telefone,
    clienteEmail: dadosCliente.email,
    codigoCliente: dados.codigoCliente,
    descontoValor: dados.descontoValor,
    descontoTipo: dados.descontoTipo,
    subtotal: totais.subtotal,
    desconto: totais.desconto,
    total: totais.total,
    formaPagamento: dados.formaPagamento,
    observacoes: dados.observacoes,
  };
}

export async function rotasOrcamentos(app: FastifyInstance) {
  app.addHook('preHandler', app.autenticar);

  app.get('/', async (req) => {
    const q = orcamentoListaQuerySchema.parse(req.query);
    const filtros: SQL[] = [eq(orcamentos.empresaId, req.usuario.empresaId)];
    if (q.status) filtros.push(eq(orcamentos.status, q.status));
    if (q.busca) {
      const digitos = somenteDigitos(q.busca);
      const numero = /^\d{1,9}$/.test(q.busca) ? Number(q.busca) : null;
      filtros.push(
        or(
          ilike(orcamentos.clienteRazaoSocial, `%${escaparLike(q.busca)}%`),
          digitos ? ilike(orcamentos.clienteCpfCnpj, `%${digitos}%`) : undefined,
          numero !== null ? eq(orcamentos.numero, numero) : undefined,
        )!,
      );
    }
    const where = and(...filtros);
    const [dados, total] = await Promise.all([
      db.select().from(orcamentos).where(where).orderBy(desc(orcamentos.numero)).limit(q.porPagina).offset((q.pagina - 1) * q.porPagina),
      db.$count(orcamentos, where),
    ]);
    return { dados: dados.map(orcamentoResumoDto), total, pagina: q.pagina, porPagina: q.porPagina };
  });

  app.get('/resumo', async (req): Promise<Resumo> => {
    const empresaId = req.usuario.empresaId;
    const [grupos, [cli], [est]] = await Promise.all([
      db
        .select({ status: orcamentos.status, quantidade: count(), total: sum(orcamentos.total) })
        .from(orcamentos)
        .where(eq(orcamentos.empresaId, empresaId))
        .groupBy(orcamentos.status),
      db.select({ n: count() }).from(clientes).where(eq(clientes.empresaId, empresaId)),
      db
        .select({ n: count() })
        .from(itensEstoque)
        .where(and(eq(itensEstoque.empresaId, empresaId), lte(sql`${itensEstoque.quantidadeEstoque} - ${itensEstoque.quantidadeReservada}`, 0))),
    ]);
    const porStatus = Object.fromEntries(STATUS_ORCAMENTO.map((s) => [s, { quantidade: 0, total: 0 }])) as Resumo['porStatus'];
    for (const g of grupos) porStatus[g.status] = { quantidade: g.quantidade, total: Number(g.total ?? 0) };
    return { porStatus, totalClientes: cli?.n ?? 0, itensEstoqueBaixo: est?.n ?? 0 };
  });

  /** Dados para preencher um orçamento novo: número previsto, data, validade e observações padrão. */
  app.get('/novo', async (req) => {
    const [e] = await db.select().from(empresas).where(eq(empresas.id, req.usuario.empresaId));
    const data = hojeIso();
    return {
      numero: e!.proximoNumero,
      data,
      validade: somarDias(data, e!.validadePadraoDias),
      observacoes: e!.observacoesPadrao,
    };
  });

  app.get<{ Params: { id: string } }>('/:id', async (req) => orcamentoDto(await buscarCompleto(db, req.params.id, req.usuario.empresaId)));

  app.post('/', async (req, reply) => {
    const dados = orcamentoSchema.parse(req.body);
    const { empresaId, id: usuarioId } = req.usuario;
    const o = await db.transaction(async (tx) => {
      const campos = await prepararCampos(tx, empresaId, dados);
      const numero = await proximoNumero(tx, empresaId);
      const [novo] = await tx.insert(orcamentos).values({ ...campos, empresaId, numero, criadoPorId: usuarioId }).returning();
      await inserirItens(tx, novo!.id, dados.itens);
      return buscarCompleto(tx, novo!.id, empresaId);
    });
    return reply.status(201).send(orcamentoDto(o));
  });

  app.put<{ Params: { id: string } }>('/:id', async (req) => {
    const dados = orcamentoSchema.parse(req.body);
    const { empresaId } = req.usuario;
    const o = await db.transaction(async (tx) => {
      const [atual] = await tx
        .select({ id: orcamentos.id, status: orcamentos.status })
        .from(orcamentos)
        .where(and(eq(orcamentos.id, req.params.id), eq(orcamentos.empresaId, empresaId)))
        .for('update');
      if (!atual) throw naoEncontrado('Orçamento');
      if (STATUS_BLOQUEADOS.includes(atual.status)) {
        throw conflito('Orçamentos aprovados ou concluídos não podem ser editados. Volte o status para "Enviado" antes.');
      }
      const campos = await prepararCampos(tx, empresaId, dados);
      await tx.update(orcamentos).set(campos).where(eq(orcamentos.id, atual.id));
      await tx.delete(orcamentoItens).where(eq(orcamentoItens.orcamentoId, atual.id));
      await inserirItens(tx, atual.id, dados.itens);
      return buscarCompleto(tx, atual.id, empresaId);
    });
    return orcamentoDto(o);
  });

  /** Muda o status. Aprovar reserva o estoque; concluir dá baixa; sair de "aprovado" libera a reserva. */
  app.patch<{ Params: { id: string } }>('/:id/status', async (req) => {
    const { status: novo } = statusSchema.parse(req.body);
    const { empresaId } = req.usuario;
    const o = await db.transaction(async (tx) => {
      const [atual] = await tx
        .select({ id: orcamentos.id, status: orcamentos.status })
        .from(orcamentos)
        .where(and(eq(orcamentos.id, req.params.id), eq(orcamentos.empresaId, empresaId)))
        .for('update');
      if (!atual) throw naoEncontrado('Orçamento');
      const anterior = atual.status;
      if (anterior !== novo) {
        if (!TRANSICOES[anterior].includes(novo)) throw new AppError(400, `Não é possível mudar de ${anterior} para ${novo}`);
        if (novo === 'APROVADO') await movimentarEstoqueDoOrcamento(tx, empresaId, atual.id, 'RESERVA');
        else if (novo === 'CONCLUIDO') await movimentarEstoqueDoOrcamento(tx, empresaId, atual.id, 'BAIXA');
        else if (anterior === 'APROVADO') await movimentarEstoqueDoOrcamento(tx, empresaId, atual.id, 'LIBERACAO');
        await tx.update(orcamentos).set({ status: novo }).where(eq(orcamentos.id, atual.id));
      }
      return buscarCompleto(tx, atual.id, empresaId);
    });
    return orcamentoDto(o);
  });

  app.post<{ Params: { id: string } }>('/:id/duplicar', async (req, reply) => {
    const { empresaId, id: usuarioId } = req.usuario;
    const o = await db.transaction(async (tx) => {
      const origem = await buscarCompleto(tx, req.params.id, empresaId);
      const [e] = await tx.select().from(empresas).where(eq(empresas.id, empresaId));
      const numero = await proximoNumero(tx, empresaId);
      const { id: _i, numero: _n, status: _s, criadoEm: _c, atualizadoEm: _a, itens, criadoPor: _cp, criadoPorId: _cpi, ...resto } = origem;
      const data = hojeIso();
      const [novo] = await tx
        .insert(orcamentos)
        .values({ ...resto, numero, status: 'RASCUNHO', data, validade: somarDias(data, e!.validadePadraoDias), criadoPorId: usuarioId })
        .returning({ id: orcamentos.id });
      await inserirItens(tx, novo!.id, itens);
      return buscarCompleto(tx, novo!.id, empresaId);
    });
    return reply.status(201).send(orcamentoDto(o));
  });

  app.delete<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const { empresaId } = req.usuario;
    const [o] = await db
      .select({ id: orcamentos.id, status: orcamentos.status })
      .from(orcamentos)
      .where(and(eq(orcamentos.id, req.params.id), eq(orcamentos.empresaId, empresaId)));
    if (!o) throw naoEncontrado('Orçamento');
    if (STATUS_BLOQUEADOS.includes(o.status)) throw conflito('Orçamentos aprovados ou concluídos não podem ser excluídos');
    const fotos = await db
      .select({ chave: relatorioFotos.chave })
      .from(relatorioFotos)
      .innerJoin(relatoriosTecnicos, eq(relatorioFotos.relatorioId, relatoriosTecnicos.id))
      .where(eq(relatoriosTecnicos.orcamentoId, o.id));
    await db.delete(orcamentos).where(eq(orcamentos.id, o.id)); // o relatório e as fotos saem do banco em cascata
    await removerArquivos(req.log, ...fotos.map((f) => f.chave));
    return reply.status(204).send();
  });
}
