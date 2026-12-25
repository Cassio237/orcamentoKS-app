import type { FastifyInstance } from 'fastify';
import { and, asc, eq, ilike, or, type SQL } from 'drizzle-orm';
import { listaQuerySchema, servicoSchema } from '@orcamentoks/shared';
import { db } from '../db';
import { servicoEstoque } from '../db/schema';
import { gerarCodigo } from '../lib/codigos';
import { codigoObrigatorio, naoEncontrado } from '../lib/erros';
import { servicoDto } from '../lib/serializar';
import { importar } from '../lib/importar';
import { limitePlanilha, receberPlanilha } from '../lib/planilha';
import { escaparLike } from '../lib/util';

/** Catálogo de serviços. Orçamentos copiam nome e preço: mudar ou excluir aqui não altera os já feitos. */
export async function rotasServicos(app: FastifyInstance) {
  app.addHook('preHandler', app.autenticar);

  const doTenant = (id: string, empresaId: string) => and(eq(servicoEstoque.id, id), eq(servicoEstoque.empresaId, empresaId));

  app.get('/', async (req) => {
    const q = listaQuerySchema.parse(req.query);
    const filtros: SQL[] = [eq(servicoEstoque.empresaId, req.usuario.empresaId)];
    if (q.busca) {
      const termo = `%${escaparLike(q.busca)}%`;
      filtros.push(or(ilike(servicoEstoque.nome, termo), ilike(servicoEstoque.codigo, termo), ilike(servicoEstoque.codigoExterno, termo))!);
    }
    const where = and(...filtros);
    const [dados, total] = await Promise.all([
      db.select().from(servicoEstoque).where(where).orderBy(asc(servicoEstoque.nome)).limit(q.porPagina).offset((q.pagina - 1) * q.porPagina),
      db.$count(servicoEstoque, where),
    ]);
    return { dados: dados.map(servicoDto), total, pagina: q.pagina, porPagina: q.porPagina };
  });

  app.get<{ Params: { id: string } }>('/:id', async (req) => {
    const [s] = await db.select().from(servicoEstoque).where(doTenant(req.params.id, req.usuario.empresaId));
    if (!s) throw naoEncontrado('Serviço');
    return servicoDto(s);
  });

  app.post('/', async (req, reply) => {
    const dados = servicoSchema.parse(req.body);
    const { empresaId } = req.usuario;
    const s = await db.transaction(async (tx) => {
      const codigo = dados.codigo || (await gerarCodigo(tx, empresaId, 'servico'));
      const [novo] = await tx.insert(servicoEstoque).values({ ...dados, codigo, empresaId }).returning();
      return novo!;
    });
    return reply.status(201).send(servicoDto(s));
  });

  /** Planilha CSV ou XLSX com código (externo), descrição e preço. Com ?simular=1, só confere. */
  app.post<{ Querystring: { simular?: string } }>('/importar', limitePlanilha, async (req) =>
    importar('servico', req.usuario.empresaId, await receberPlanilha(req), req.query.simular === '1'),
  );

  app.put<{ Params: { id: string } }>('/:id', async (req) => {
    const dados = servicoSchema.parse(req.body);
    if (!dados.codigo) throw codigoObrigatorio();
    const [s] = await db.update(servicoEstoque).set(dados).where(doTenant(req.params.id, req.usuario.empresaId)).returning();
    if (!s) throw naoEncontrado('Serviço');
    return servicoDto(s);
  });

  app.delete<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const [s] = await db.delete(servicoEstoque).where(doTenant(req.params.id, req.usuario.empresaId)).returning({ id: servicoEstoque.id });
    if (!s) throw naoEncontrado('Serviço');
    return reply.status(204).send();
  });
}
