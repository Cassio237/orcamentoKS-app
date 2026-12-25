import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public campos?: Record<string, string>,
    /** Código estável para o cliente tratar o erro sem depender do texto. */
    public codigo?: string,
  ) {
    super(message);
  }
}

export const naoEncontrado = (o = 'Registro') => new AppError(404, `${o} não encontrado`);
export const codigoObrigatorio = () => new AppError(400, 'Dados inválidos', { codigo: 'Informe o código interno' });
export const conflito = (msg: string) => new AppError(409, msg);
export const proibido = (msg = 'Você não tem permissão para isso') => new AppError(403, msg);

export function registrarTratamentoDeErros(app: FastifyInstance) {
  app.setErrorHandler((erro: FastifyError | Error, req, reply) => {
    if (erro instanceof AppError) {
      return reply.status(erro.status).send({ erro: erro.message, campos: erro.campos, codigo: erro.codigo });
    }
    if (erro instanceof ZodError) {
      const campos: Record<string, string> = {};
      for (const issue of erro.issues) {
        const chave = issue.path.join('.');
        if (!campos[chave]) campos[chave] = issue.message;
      }
      return reply.status(400).send({ erro: 'Dados inválidos', campos });
    }
    // Erros do PostgreSQL (o Drizzle embrulha o erro original em `cause`)
    const pgCode = (erro as { code?: string }).code ?? (erro as { cause?: { code?: string } }).cause?.code;
    const restricao = (erro as { constraint?: string }).constraint ?? (erro as { cause?: { constraint?: string } }).cause?.constraint;
    if (pgCode === '23505' && restricao?.endsWith('_codigo_uq')) {
      const msg = 'Já existe um cadastro com esse código';
      return reply.status(409).send({ erro: msg, campos: { codigo: msg } });
    }
    if (pgCode === '23505') return reply.status(409).send({ erro: 'Já existe um registro com esses dados' });
    if (pgCode === '22P02') return reply.status(404).send({ erro: 'Registro não encontrado' }); // id mal formatado
    if ((erro as FastifyError).code === 'FST_REQ_FILE_TOO_LARGE') return reply.status(413).send({ erro: 'Arquivo muito grande' });
    const status = (erro as FastifyError).statusCode;
    if (status && status < 500) return reply.status(status).send({ erro: erro.message });

    req.log.error(erro);
    return reply.status(500).send({ erro: 'Erro interno do servidor' });
  });
}
