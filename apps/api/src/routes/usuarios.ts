import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { and, asc, eq } from 'drizzle-orm';
import { usuarioAtualizarSchema, usuarioCriarSchema } from '@orcamentoks/shared';
import { db } from '../db';
import { usuarios } from '../db/schema';
import { AppError, conflito, naoEncontrado } from '../lib/erros';
import { usuarioDto } from '../lib/serializar';
import { revogarTodasDoUsuario } from '../lib/sessoes';

export async function rotasUsuarios(app: FastifyInstance) {
  app.addHook('preHandler', app.autenticar);
  app.addHook('preHandler', app.exigirAdmin);

  const doTenant = (id: string, empresaId: string) =>
    and(eq(usuarios.id, id), eq(usuarios.empresaId, empresaId), eq(usuarios.ativo, true));

  app.get('/', async (req) => {
    const lista = await db
      .select()
      .from(usuarios)
      .where(and(eq(usuarios.empresaId, req.usuario.empresaId), eq(usuarios.ativo, true)))
      .orderBy(asc(usuarios.nome));
    return lista.map(usuarioDto);
  });

  app.post('/', async (req, reply) => {
    const dados = usuarioCriarSchema.parse(req.body);
    const [existe] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, dados.email));
    if (existe) throw conflito('Este e-mail já está em uso');
    const [u] = await db
      .insert(usuarios)
      .values({
        empresaId: req.usuario.empresaId,
        nome: dados.nome,
        email: dados.email,
        papel: dados.papel,
        senhaHash: await bcrypt.hash(dados.senha, 10),
      })
      .returning();
    return reply.status(201).send(usuarioDto(u!));
  });

  app.put<{ Params: { id: string } }>('/:id', async (req) => {
    const dados = usuarioAtualizarSchema.parse(req.body);
    if (req.params.id === req.usuario.id && dados.papel !== 'ADMIN') {
      throw new AppError(400, 'Você não pode remover seu próprio acesso de administrador');
    }
    const [u] = await db
      .update(usuarios)
      .set({
        nome: dados.nome,
        papel: dados.papel,
        ...(dados.senha ? { senhaHash: await bcrypt.hash(dados.senha, 10) } : {}),
      })
      .where(doTenant(req.params.id, req.usuario.empresaId))
      .returning();
    if (!u) throw naoEncontrado('Usuário');
    // Senha trocada pelo administrador: a pessoa precisa entrar de novo em todos os dispositivos
    if (dados.senha && u.id !== req.usuario.id) await revogarTodasDoUsuario(u.id);
    return usuarioDto(u);
  });

  /** Desativa (não apaga, para manter o histórico de quem criou cada orçamento) e libera o e-mail. */
  app.delete<{ Params: { id: string } }>('/:id', async (req, reply) => {
    if (req.params.id === req.usuario.id) throw new AppError(400, 'Você não pode remover a si mesmo');
    const r = await db
      .update(usuarios)
      .set({ ativo: false, email: `removido-${Date.now()}-${req.params.id}@removido.local` })
      .where(doTenant(req.params.id, req.usuario.empresaId))
      .returning({ id: usuarios.id });
    if (!r.length) throw naoEncontrado('Usuário');
    await revogarTodasDoUsuario(req.params.id);
    return reply.status(204).send();
  });
}
