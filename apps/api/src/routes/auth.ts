import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import bcrypt from 'bcryptjs';
import { and, desc, eq, gt, isNull, max, min, sql } from 'drizzle-orm';
import {
  cadastroSchema,
  esqueciSenhaSchema,
  loginSchema,
  redefinirSenhaSchema,
  tokenSchema,
  trocarSenhaSchema,
  type Sessao,
  type SessaoAtiva,
} from '@orcamentoks/shared';
import { z } from 'zod';
import { db } from '../db';
import { empresas, sessoes, usuarios } from '../db/schema';
import { AppError, conflito, naoEncontrado } from '../lib/erros';
import { empresaDto, usuarioDto } from '../lib/serializar';
import {
  COOKIE_SESSAO,
  apagarCookieSessao,
  criarSessao,
  ehClienteApp,
  gravarCookieSessao,
  renovarSessao,
  revogarFamilia,
  revogarTodasDoUsuario,
} from '../lib/sessoes';
import { consumirTokenUsoUnico, criarTokenUsoUnico } from '../lib/tokensUsoUnico';
import { emails, enviarEmail } from '../lib/email';
import { env } from '../env';

const limiteAuth = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };
// Hash válido de uma senha aleatória: compara mesmo quando o e-mail não existe (evita descobrir e-mails pelo tempo de resposta)
const HASH_FALSO = bcrypt.hashSync(crypto.randomUUID(), 10);
const UMA_HORA = 60 * 60 * 1000;
const SETE_DIAS = 7 * 24 * UMA_HORA;

export async function rotasAuth(app: FastifyInstance) {
  /** Monta a resposta de sessão. No site, o token de renovação vai em cookie; em apps, no corpo. */
  const responderSessao = async (req: FastifyRequest, reply: FastifyReply, usuarioId: string, familia: string, tokenRenovacao: string) => {
    const u = await db.query.usuarios.findFirst({ where: eq(usuarios.id, usuarioId), with: { empresa: true } });
    if (!u || !u.ativo) throw new AppError(401, 'Usuário sem acesso');
    const token = app.jwt.sign({ sub: u.id, emp: u.empresaId, sid: familia });
    const { exp } = app.jwt.decode<{ exp: number }>(token)!;
    const sessao: Sessao = { token, expiraEm: exp - Math.floor(Date.now() / 1000), usuario: usuarioDto(u), empresa: empresaDto(u.empresa) };
    if (ehClienteApp(req)) sessao.tokenRenovacao = tokenRenovacao;
    else gravarCookieSessao(reply, tokenRenovacao);
    return sessao;
  };

  const enviarConfirmacao = async (u: { id: string; nome: string; email: string }) => {
    const token = await criarTokenUsoUnico(u.id, 'CONFIRMAR_EMAIL', SETE_DIAS);
    await enviarEmail(emails.confirmarEmail(u.email, u.nome, `${env.APP_URL}/confirmar-email?token=${token}`));
  };

  app.get('/config', async () => ({ permitirCadastro: env.PERMITIR_CADASTRO }));

  /** Cria uma nova empresa e o primeiro usuário (administrador). */
  app.post('/cadastro', limiteAuth, async (req, reply) => {
    if (!env.PERMITIR_CADASTRO) throw new AppError(403, 'Cadastro de novas empresas desativado');
    const dados = cadastroSchema.parse(req.body);
    const [existe] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, dados.email));
    if (existe) throw conflito('Este e-mail já está em uso');

    const senhaHash = await bcrypt.hash(dados.senha, 10);
    const u = await db.transaction(async (tx) => {
      const [empresa] = await tx.insert(empresas).values({ nome: dados.empresaNome, responsavel: dados.nome }).returning();
      const [novo] = await tx
        .insert(usuarios)
        .values({ empresaId: empresa!.id, nome: dados.nome, email: dados.email, senhaHash, papel: 'ADMIN' })
        .returning();
      return novo!;
    });
    await enviarConfirmacao(u).catch((e) => req.log.error(e, 'Falha ao enviar e-mail de confirmação'));
    const { familia, tokenRenovacao } = await criarSessao(req, u.id);
    return reply.status(201).send(await responderSessao(req, reply, u.id, familia, tokenRenovacao));
  });

  app.post('/login', limiteAuth, async (req, reply) => {
    const { email, senha } = loginSchema.parse(req.body);
    const [u] = await db.select().from(usuarios).where(eq(usuarios.email, email));
    const ok = await bcrypt.compare(senha, u?.senhaHash ?? HASH_FALSO);
    if (!u || !ok || !u.ativo) throw new AppError(401, 'E-mail ou senha incorretos');
    const { familia, tokenRenovacao } = await criarSessao(req, u.id);
    return responderSessao(req, reply, u.id, familia, tokenRenovacao);
  });

  /** Troca o token de renovação (cookie ou corpo) por um novo token de acesso. */
  app.post('/renovar', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const corpo = z.object({ tokenRenovacao: z.string().optional() }).parse(req.body ?? {});
    const token = ehClienteApp(req) ? corpo.tokenRenovacao : req.cookies[COOKIE_SESSAO];
    // Site abrindo sem cookie: não é erro, apenas não há sessão
    if (!token) return reply.status(204).send();
    try {
      const s = await renovarSessao(req, token);
      return responderSessao(req, reply, s.usuarioId, s.familia, s.tokenRenovacao);
    } catch (e) {
      if (e instanceof AppError && e.status === 401 && !ehClienteApp(req)) apagarCookieSessao(reply);
      throw e;
    }
  });

  app.post('/sair', { preHandler: app.autenticar }, async (req, reply) => {
    await revogarFamilia(req.usuario.sessao);
    apagarCookieSessao(reply);
    return reply.status(204).send();
  });

  app.get('/me', { preHandler: app.autenticar }, async (req) => {
    const u = await db.query.usuarios.findFirst({ where: eq(usuarios.id, req.usuario.id), with: { empresa: true } });
    return { usuario: usuarioDto(u!), empresa: empresaDto(u!.empresa) };
  });

  /** Troca a senha e desconecta os outros dispositivos. */
  app.post('/me/senha', { preHandler: app.autenticar, ...limiteAuth }, async (req, reply) => {
    const { senhaAtual, novaSenha } = trocarSenhaSchema.parse(req.body);
    const [u] = await db.select().from(usuarios).where(eq(usuarios.id, req.usuario.id));
    if (!u || !(await bcrypt.compare(senhaAtual, u.senhaHash))) {
      throw new AppError(400, 'Senha atual incorreta', { senhaAtual: 'Senha atual incorreta' });
    }
    await db.update(usuarios).set({ senhaHash: await bcrypt.hash(novaSenha, 10) }).where(eq(usuarios.id, u.id));
    await db
      .update(sessoes)
      .set({ revogadaEm: new Date() })
      .where(and(eq(sessoes.usuarioId, u.id), isNull(sessoes.revogadaEm), sql`${sessoes.familia} <> ${req.usuario.sessao}`));
    return reply.status(204).send();
  });

  // ---------- Dispositivos conectados ----------
  app.get('/sessoes', { preHandler: app.autenticar }, async (req): Promise<SessaoAtiva[]> => {
    const ativas = await db
      .selectDistinctOn([sessoes.familia], { familia: sessoes.familia, dispositivo: sessoes.dispositivo, ip: sessoes.ip, ultimoUsoEm: sessoes.criadoEm })
      .from(sessoes)
      .where(and(eq(sessoes.usuarioId, req.usuario.id), isNull(sessoes.revogadaEm), isNull(sessoes.substituidaEm), gt(sessoes.expiraEm, new Date())))
      .orderBy(sessoes.familia, desc(sessoes.criadoEm));
    if (!ativas.length) return [];
    const inicio = await db
      .select({ familia: sessoes.familia, criadoEm: min(sessoes.criadoEm), ultimo: max(sessoes.criadoEm) })
      .from(sessoes)
      .where(eq(sessoes.usuarioId, req.usuario.id))
      .groupBy(sessoes.familia);
    const porFamilia = new Map(inicio.map((i) => [i.familia, i]));
    return ativas
      .map((s) => ({
        id: s.familia,
        dispositivo: s.dispositivo,
        ip: s.ip,
        criadoEm: (porFamilia.get(s.familia)?.criadoEm ?? s.ultimoUsoEm).toISOString(),
        ultimoUsoEm: s.ultimoUsoEm.toISOString(),
        atual: s.familia === req.usuario.sessao,
      }))
      .sort((a, b) => Number(b.atual) - Number(a.atual) || b.ultimoUsoEm.localeCompare(a.ultimoUsoEm));
  });

  app.delete<{ Params: { id: string } }>('/sessoes/:id', { preHandler: app.autenticar }, async (req, reply) => {
    const r = await db
      .update(sessoes)
      .set({ revogadaEm: new Date() })
      .where(and(eq(sessoes.familia, req.params.id), eq(sessoes.usuarioId, req.usuario.id), isNull(sessoes.revogadaEm)))
      .returning({ id: sessoes.id });
    if (!r.length) throw naoEncontrado('Sessão');
    if (req.params.id === req.usuario.sessao) apagarCookieSessao(reply);
    return reply.status(204).send();
  });

  /** Sai de todos os dispositivos, inclusive este. */
  app.post('/sair-de-todos', { preHandler: app.autenticar }, async (req, reply) => {
    await revogarTodasDoUsuario(req.usuario.id);
    apagarCookieSessao(reply);
    return reply.status(204).send();
  });

  // ---------- Recuperação de senha ----------
  /** Sempre responde 204, exista o e-mail ou não (não revela quem tem conta). */
  app.post('/esqueci-senha', { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const { email } = esqueciSenhaSchema.parse(req.body);
    const [u] = await db.select().from(usuarios).where(and(eq(usuarios.email, email), eq(usuarios.ativo, true)));
    if (u) {
      const token = await criarTokenUsoUnico(u.id, 'REDEFINIR_SENHA', UMA_HORA);
      await enviarEmail(emails.redefinirSenha(u.email, u.nome, `${env.APP_URL}/redefinir-senha?token=${token}`)).catch((e) =>
        req.log.error(e, 'Falha ao enviar e-mail de redefinição'),
      );
    }
    return reply.status(204).send();
  });

  /** Define a nova senha e desconecta todos os dispositivos. */
  app.post('/redefinir-senha', limiteAuth, async (req, reply) => {
    const { token, senha } = redefinirSenhaSchema.parse(req.body);
    const usuarioId = await consumirTokenUsoUnico(token, 'REDEFINIR_SENHA');
    // Quem recebeu o link no e-mail provou que é dono dele: aproveita para confirmar o e-mail
    await db
      .update(usuarios)
      .set({ senhaHash: await bcrypt.hash(senha, 10), emailVerificadoEm: sql`COALESCE(${usuarios.emailVerificadoEm}, NOW())` })
      .where(eq(usuarios.id, usuarioId));
    await revogarTodasDoUsuario(usuarioId);
    return reply.status(204).send();
  });

  // ---------- Confirmação de e-mail ----------
  app.post('/confirmar-email', limiteAuth, async (req, reply) => {
    const { token } = tokenSchema.parse(req.body);
    const usuarioId = await consumirTokenUsoUnico(token, 'CONFIRMAR_EMAIL');
    await db.update(usuarios).set({ emailVerificadoEm: new Date() }).where(eq(usuarios.id, usuarioId));
    return reply.status(204).send();
  });

  app.post('/reenviar-confirmacao', { preHandler: app.autenticar, config: { rateLimit: { max: 3, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const [u] = await db.select().from(usuarios).where(eq(usuarios.id, req.usuario.id));
    if (u && !u.emailVerificadoEm) await enviarConfirmacao(u);
    return reply.status(204).send();
  });
}
