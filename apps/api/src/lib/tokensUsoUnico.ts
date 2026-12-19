import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db';
import { tokensUsoUnico } from '../db/schema';
import { AppError } from './erros';
import { gerarToken, hashToken } from './tokens';

type Tipo = 'REDEFINIR_SENHA' | 'CONFIRMAR_EMAIL';

/** Cria um token novo e invalida os anteriores do mesmo tipo ainda não usados. */
export async function criarTokenUsoUnico(usuarioId: string, tipo: Tipo, validadeMs: number) {
  const token = gerarToken();
  await db.transaction(async (tx) => {
    await tx
      .update(tokensUsoUnico)
      .set({ usadoEm: new Date() })
      .where(and(eq(tokensUsoUnico.usuarioId, usuarioId), eq(tokensUsoUnico.tipo, tipo), isNull(tokensUsoUnico.usadoEm)));
    await tx.insert(tokensUsoUnico).values({ usuarioId, tipo, tokenHash: hashToken(token), expiraEm: new Date(Date.now() + validadeMs) });
  });
  return token;
}

/** Marca o token como usado e devolve o usuário. Falha se for inválido, usado ou expirado. */
export async function consumirTokenUsoUnico(token: string, tipo: Tipo) {
  const [t] = await db
    .update(tokensUsoUnico)
    .set({ usadoEm: new Date() })
    .where(
      and(
        eq(tokensUsoUnico.tokenHash, hashToken(token)),
        eq(tokensUsoUnico.tipo, tipo),
        isNull(tokensUsoUnico.usadoEm),
        gt(tokensUsoUnico.expiraEm, new Date()),
      ),
    )
    .returning({ usuarioId: tokensUsoUnico.usuarioId });
  if (!t) throw new AppError(400, 'Este link é inválido, já foi usado ou expirou. Peça um novo.', undefined, 'TOKEN_INVALIDO');
  return t.usuarioId;
}
