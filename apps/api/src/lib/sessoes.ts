import { and, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { db } from '../db';
import { sessoes } from '../db/schema';
import { emProducao, env } from '../env';
import { AppError } from './erros';
import { gerarToken, hashToken } from './tokens';

export const COOKIE_SESSAO = 'oks_sessao';
const CAMINHO_COOKIE = '/api/v1/auth';

/** Apps (mobile) pedem o token no corpo; o site recebe em cookie httpOnly (inacessível a JavaScript). */
export const ehClienteApp = (req: FastifyRequest) => req.headers['x-cliente'] === 'app';

const descreverDispositivo = (req: FastifyRequest) => {
  const nome = req.headers['x-dispositivo'];
  if (typeof nome === 'string' && nome.trim()) return nome.trim().slice(0, 120);
  return (req.headers['user-agent'] ?? '').slice(0, 200);
};

const expiracao = () => new Date(Date.now() + env.SESSAO_DIAS * 24 * 60 * 60 * 1000);

/** Cria uma sessão nova (login). Devolve a família (vai no token de acesso) e o token de renovação. */
export async function criarSessao(req: FastifyRequest, usuarioId: string) {
  const token = gerarToken();
  const familia = crypto.randomUUID();
  await db.insert(sessoes).values({
    usuarioId,
    familia,
    tokenHash: hashToken(token),
    dispositivo: descreverDispositivo(req),
    ip: req.ip,
    expiraEm: expiracao(),
  });
  return { familia, tokenRenovacao: token };
}

/**
 * Troca o token de renovação por um novo (rotação).
 * - Token desconhecido, expirado ou revogado: 401.
 * - Token já trocado há pouco (duas abas renovando juntas): 409, o cliente tenta de novo.
 * - Token já trocado há mais tempo: provável roubo, revoga a família inteira.
 */
export async function renovarSessao(req: FastifyRequest, token: string) {
  const resultado = await db.transaction(async (tx) => {
    const [s] = await tx.select().from(sessoes).where(eq(sessoes.tokenHash, hashToken(token))).for('update');
    if (!s || s.revogadaEm || s.expiraEm < new Date()) return { erro: 'invalida' as const };

    if (s.substituidaEm) {
      if (Date.now() - s.substituidaEm.getTime() < 30_000) return { erro: 'concorrente' as const };
      // Importante: revoga e CONFIRMA a transação antes de responder com erro
      // (lançar o erro aqui dentro desfaria a revogação).
      await tx.update(sessoes).set({ revogadaEm: new Date() }).where(eq(sessoes.familia, s.familia));
      return { erro: 'reuso' as const, familia: s.familia };
    }

    const novo = gerarToken();
    await tx.update(sessoes).set({ substituidaEm: new Date() }).where(eq(sessoes.id, s.id));
    await tx.insert(sessoes).values({
      usuarioId: s.usuarioId,
      familia: s.familia,
      tokenHash: hashToken(novo),
      dispositivo: s.dispositivo,
      ip: req.ip,
      expiraEm: expiracao(),
    });
    return { usuarioId: s.usuarioId, familia: s.familia, tokenRenovacao: novo };
  });

  if ('erro' in resultado) {
    if (resultado.erro === 'concorrente') throw new AppError(409, 'Renovação concorrente', undefined, 'RENOVACAO_CONCORRENTE');
    if (resultado.erro === 'reuso') {
      req.log.warn({ familia: resultado.familia }, 'Reuso de token de renovação: sessão revogada');
      throw new AppError(401, 'Sessão encerrada por segurança. Entre novamente.', undefined, 'SESSAO_ENCERRADA');
    }
    throw new AppError(401, 'Sessão expirada. Entre novamente.', undefined, 'SEM_SESSAO');
  }
  return resultado;
}

export async function revogarFamilia(familia: string) {
  await db.update(sessoes).set({ revogadaEm: new Date() }).where(and(eq(sessoes.familia, familia), isNull(sessoes.revogadaEm)));
}

export async function revogarTodasDoUsuario(usuarioId: string) {
  await db.update(sessoes).set({ revogadaEm: new Date() }).where(and(eq(sessoes.usuarioId, usuarioId), isNull(sessoes.revogadaEm)));
}

/** A família continua válida? (usado a cada requisição: revogar desconecta na hora) */
export async function familiaAtiva(familia: string) {
  const [s] = await db
    .select({ id: sessoes.id })
    .from(sessoes)
    .where(and(eq(sessoes.familia, familia), isNull(sessoes.revogadaEm), isNull(sessoes.substituidaEm), gt(sessoes.expiraEm, new Date())))
    .limit(1);
  return !!s;
}

export function gravarCookieSessao(reply: FastifyReply, token: string) {
  reply.setCookie(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: emProducao,
    sameSite: env.COOKIE_SAMESITE,
    domain: env.COOKIE_DOMINIO,
    path: CAMINHO_COOKIE,
    maxAge: env.SESSAO_DIAS * 24 * 60 * 60,
  });
}

export function apagarCookieSessao(reply: FastifyReply) {
  reply.clearCookie(COOKIE_SESSAO, { path: CAMINHO_COOKIE, domain: env.COOKIE_DOMINIO });
}
