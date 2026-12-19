import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import fp from 'fastify-plugin';
import { env } from '../env';
import { familiaAtiva } from './sessoes';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { usuarios } from '../db/schema';
import { AppError, proibido } from './erros';

export interface TokenPayload {
  sub: string;
  emp: string;
  /** Família da sessão (dispositivo). Revogar a família invalida o token na hora. */
  sid: string;
}

export interface UsuarioAutenticado {
  id: string;
  sessao: string;
  empresaId: string;
  papel: 'ADMIN' | 'MEMBRO';
  nome: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: TokenPayload;
    user: TokenPayload;
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    usuario: UsuarioAutenticado;
  }
  interface FastifyInstance {
    autenticar: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    exigirAdmin: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const authPlugin = fp(async (app: FastifyInstance) => {
  await app.register(fastifyJwt, { secret: env.JWT_SECRET, sign: { expiresIn: env.ACESSO_EXPIRA_EM } });

  app.decorateRequest('usuario', null as unknown as UsuarioAutenticado);

  app.decorate('autenticar', async (req: FastifyRequest) => {
    try {
      await req.jwtVerify();
    } catch {
      throw new AppError(401, 'Sessão expirada ou inválida. Faça login novamente.', undefined, 'TOKEN_INVALIDO');
    }
    // Confere no banco a cada requisição: usuário desativado perde o acesso na hora.
    const [u] = await db
      .select({ id: usuarios.id, empresaId: usuarios.empresaId, papel: usuarios.papel, nome: usuarios.nome, ativo: usuarios.ativo })
      .from(usuarios)
      .where(eq(usuarios.id, req.user.sub));
    if (!u || !u.ativo || u.empresaId !== req.user.emp) throw new AppError(401, 'Usuário sem acesso', undefined, 'SEM_ACESSO');
    if (!(await familiaAtiva(req.user.sid))) throw new AppError(401, 'Sessão encerrada. Entre novamente.', undefined, 'SESSAO_ENCERRADA');
    req.usuario = { id: u.id, sessao: req.user.sid, empresaId: u.empresaId, papel: u.papel, nome: u.nome };
  });

  app.decorate('exigirAdmin', async (req: FastifyRequest) => {
    if (req.usuario?.papel !== 'ADMIN') throw proibido('Apenas administradores podem fazer isso');
  });
});
