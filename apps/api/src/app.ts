import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from './db';
import { emProducao, env } from './env';
import { authPlugin } from './lib/auth';
import { registrarTratamentoDeErros } from './lib/erros';
import { rotasAuth } from './routes/auth';
import { rotasEmpresa } from './routes/empresa';
import { rotasUsuarios } from './routes/usuarios';
import { rotasClientes } from './routes/clientes';
import { rotasEstoque } from './routes/estoque';
import { rotasOrcamentos } from './routes/orcamentos';
import { rotasRelatorio } from './routes/relatorio';
import { rotasServicos } from './routes/servicos';
import { rotasArquivos } from './routes/arquivos';

/** Versão atual da API. Apps antigos continuam usando a versão com que foram publicados. */
export const PREFIXO_API = '/api/v1';

export async function criarApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.LOG_LEVEL ?? (emProducao ? 'info' : 'debug'),
            // Nunca grava senhas, tokens ou cookies nos logs
            redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          },
    trustProxy: true, // atrás de load balancer / proxy (AWS ALB, Nginx, Render...)
    bodyLimit: 1024 * 1024,
    genReqId: (req) => (req.headers['x-request-id'] as string) || crypto.randomUUID(),
  });

  app.addHook('onSend', async (req, reply) => {
    reply.header('X-Request-Id', req.id);
  });

  registrarTratamentoDeErros(app);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameSrc: ["'self'", 'blob:'], // PDF aberto pelo botão "Imprimir"
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  // Site hospedado em outro domínio (ex.: Locaweb) precisa estar listado aqui
  const origens = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  await app.register(cors, {
    origin: origens.length ? origens : false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Cliente', 'X-Dispositivo', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });

  await app.register(cookie);
  await app.register(multipart);

  // Com várias instâncias, o limite precisa ser compartilhado (Redis); com uma só, memória basta
  const redis = env.REDIS_URL ? new (await import('ioredis')).Redis(env.REDIS_URL, { connectTimeout: 2000, maxRetriesPerRequest: 1 }) : undefined;
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute', redis, nameSpace: 'oks-limite-' });
  if (redis) app.addHook('onClose', async () => void redis.quit());

  await app.register(authPlugin);

  const saude = async () => {
    await db.execute(sql`select 1`);
    return { ok: true };
  };
  app.get('/api/health', saude); // usado por load balancers e pelo Docker

  await app.register(
    async (api) => {
      api.get('/health', saude);
      await api.register(rotasAuth, { prefix: '/auth' });
      await api.register(rotasEmpresa, { prefix: '/empresa' });
      await api.register(rotasUsuarios, { prefix: '/usuarios' });
      await api.register(rotasClientes, { prefix: '/clientes' });
      await api.register(rotasEstoque, { prefix: '/estoque' });
      await api.register(rotasServicos, { prefix: '/servicos' });
      await api.register(rotasOrcamentos, { prefix: '/orcamentos' });
      await api.register(rotasRelatorio, { prefix: '/orcamentos/:id/relatorio' });
      await api.register(rotasArquivos, { prefix: '/arquivos' });
    },
    { prefix: PREFIXO_API },
  );

  // Opcional: a mesma aplicação serve o site. Se o site estiver em outro host, deixe WEB_DIST vazio.
  const webDist = env.WEB_DIST ? resolve(env.WEB_DIST) : '';
  if (webDist && existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      setHeaders: (res, caminho) => {
        // Arquivos com hash no nome nunca mudam: cache de 1 ano. index.html e config.js sempre revalidam.
        res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(caminho) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }

  app.setNotFoundHandler((req, reply) => {
    const ehArquivo = /\.[a-z0-9]+$/i.test(req.url.split('?')[0] ?? '');
    if (webDist && req.method === 'GET' && !req.url.startsWith('/api') && !ehArquivo) {
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply.status(404).send({ erro: 'Rota não encontrada' });
  });

  return app;
}
