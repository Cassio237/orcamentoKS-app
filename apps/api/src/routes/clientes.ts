import type { FastifyInstance } from 'fastify';
import { and, asc, count, eq, ilike, or, type SQL } from 'drizzle-orm';
import { clienteSchema, listaQuerySchema, somenteDigitos } from '@orcamentoks/shared';
import { db } from '../db';
import { clientes } from '../db/schema';
import { conflito, naoEncontrado } from '../lib/erros';
import { clienteDto } from '../lib/serializar';
import { escaparLike } from '../lib/util';

export async function rotasClientes(app: FastifyInstance) {
  app.addHook('preHandler', app.autenticar);

  const doTenant = (id: string, empresaId: string) => and(eq(clientes.id, id), eq(clientes.empresaId, empresaId));

  app.get('/', async (req) => {
    const { busca, pagina, porPagina } = listaQuerySchema.parse(req.query);
    const digitos = somenteDigitos(busca);
    const filtros: SQL[] = [eq(clientes.empresaId, req.usuario.empresaId)];
    if (busca) {
      const termo = `%${escaparLike(busca)}%`;
      filtros.push(or(ilike(clientes.razaoSocial, termo), digitos ? ilike(clientes.cpfCnpj, `%${digitos}%`) : undefined)!);
    }
    const where = and(...filtros);
    const [dados, total] = await Promise.all([
      db.select().from(clientes).where(where).orderBy(asc(clientes.razaoSocial)).limit(porPagina).offset((pagina - 1) * porPagina),
      db.$count(clientes, where),
    ]);
    return { dados: dados.map(clienteDto), total, pagina, porPagina };
  });

  app.get<{ Params: { id: string } }>('/:id', async (req) => {
    const [c] = await db.select().from(clientes).where(doTenant(req.params.id, req.usuario.empresaId));
    if (!c) throw naoEncontrado('Cliente');
    return clienteDto(c);
  });

  app.post('/', async (req, reply) => {
    const dados = clienteSchema.parse(req.body);
    const [existe] = await db
      .select({ id: clientes.id })
      .from(clientes)
      .where(and(eq(clientes.empresaId, req.usuario.empresaId), eq(clientes.cpfCnpj, dados.cpfCnpj)));
    if (existe) throw conflito('Já existe um cliente com este CPF/CNPJ');
    const [c] = await db.insert(clientes).values({ ...dados, empresaId: req.usuario.empresaId }).returning();
    return reply.status(201).send(clienteDto(c!));
  });

  app.put<{ Params: { id: string } }>('/:id', async (req) => {
    const dados = clienteSchema.parse(req.body);
    const [c] = await db.update(clientes).set(dados).where(doTenant(req.params.id, req.usuario.empresaId)).returning();
    if (!c) throw naoEncontrado('Cliente');
    return clienteDto(c);
  });

  /** Os orçamentos guardam uma cópia dos dados do cliente, então continuam íntegros após a exclusão. */
  app.delete<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const r = await db.delete(clientes).where(doTenant(req.params.id, req.usuario.empresaId)).returning({ id: clientes.id });
    if (!r.length) throw naoEncontrado('Cliente');
    return reply.status(204).send();
  });
}
