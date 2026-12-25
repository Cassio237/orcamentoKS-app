import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { LOGO_MAX_BYTES, coresSchema, empresaSchema } from '@orcamentoks/shared';
import { db } from '../db';
import { empresas } from '../db/schema';
import { naoEncontrado } from '../lib/erros';
import { empresaDto } from '../lib/serializar';
import { receberImagem, removerArquivos, salvarImagem } from '../lib/imagens';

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

  /** Cores do orçamento e do relatório técnico, na tela e no PDF. */
  app.put('/cores', { preHandler: app.exigirAdmin }, async (req) => {
    const [e] = await db.update(empresas).set(coresSchema.parse(req.body)).where(eq(empresas.id, req.usuario.empresaId)).returning();
    return empresaDto(e!);
  });

  /** Envio da logo (multipart, campo "arquivo"). PNG, JPG ou WEBP, até 1 MB. */
  app.put('/logo', { preHandler: app.exigirAdmin }, async (req) => {
    const imagem = await receberImagem(req, LOGO_MAX_BYTES);
    const empresa = await buscar(req.usuario.empresaId);
    const chave = await salvarImagem(empresa.id, 'logo', imagem);
    const [e] = await db.update(empresas).set({ logoChave: chave }).where(eq(empresas.id, empresa.id)).returning();
    await removerArquivos(req.log, empresa.logoChave);
    return empresaDto(e!);
  });

  app.delete('/logo', { preHandler: app.exigirAdmin }, async (req) => {
    const empresa = await buscar(req.usuario.empresaId);
    const [e] = await db.update(empresas).set({ logoChave: null }).where(eq(empresas.id, empresa.id)).returning();
    await removerArquivos(req.log, empresa.logoChave);
    return empresaDto(e!);
  });
}
