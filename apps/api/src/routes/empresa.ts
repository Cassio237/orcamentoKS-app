import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { LOGO_MAX_BYTES, empresaSchema } from '@orcamentoks/shared';
import { db } from '../db';
import { empresas } from '../db/schema';
import { AppError, naoEncontrado } from '../lib/erros';
import { empresaDto } from '../lib/serializar';
import { armazenamento, detectarImagem, tipoMime } from '../lib/armazenamento';

export async function rotasEmpresa(app: FastifyInstance) {
  app.addHook('preHandler', app.autenticar);

  const buscar = async (id: string) => {
    const [e] = await db.select().from(empresas).where(eq(empresas.id, id));
    if (!e) throw naoEncontrado('Empresa');
    return e;
  };

  app.get('/', async (req) => empresaDto(await buscar(req.usuario.empresaId)));

  app.put('/', { preHandler: app.exigirAdmin }, async (req) => {
    const dados = empresaSchema.parse(req.body);
    const [e] = await db.update(empresas).set(dados).where(eq(empresas.id, req.usuario.empresaId)).returning();
    return empresaDto(e!);
  });

  /** Envio da logo (multipart, campo "arquivo"). PNG, JPG ou WEBP, até 1 MB. */
  app.put('/logo', { preHandler: app.exigirAdmin }, async (req) => {
    const arquivo = await req.file({ limits: { fileSize: LOGO_MAX_BYTES, files: 1 } });
    if (!arquivo) throw new AppError(400, 'Envie a imagem no campo "arquivo"');
    const dados = await arquivo.toBuffer();
    const ext = detectarImagem(dados);
    if (!ext) throw new AppError(400, 'Use uma imagem PNG, JPG ou WEBP');

    const empresa = await buscar(req.usuario.empresaId);
    // Nome único a cada envio: o navegador pode guardar em cache para sempre
    const chave = `empresas/${empresa.id}/logo-${crypto.randomUUID()}.${ext}`;
    await armazenamento.salvar(chave, dados, tipoMime(ext));
    const [e] = await db.update(empresas).set({ logoChave: chave }).where(eq(empresas.id, empresa.id)).returning();
    if (empresa.logoChave) await armazenamento.remover(empresa.logoChave).catch((err) => req.log.warn(err, 'Falha ao remover logo antiga'));
    return empresaDto(e!);
  });

  app.delete('/logo', { preHandler: app.exigirAdmin }, async (req) => {
    const empresa = await buscar(req.usuario.empresaId);
    const [e] = await db.update(empresas).set({ logoChave: null }).where(eq(empresas.id, empresa.id)).returning();
    if (empresa.logoChave) await armazenamento.remover(empresa.logoChave).catch((err) => req.log.warn(err, 'Falha ao remover logo'));
    return empresaDto(e!);
  });
}
