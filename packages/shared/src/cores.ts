import { z } from 'zod';

/** Cores do orçamento e do relatório técnico (tela e PDF), escolhidas por empresa. */
export interface CoresDocumento {
  /** Número do orçamento e valor total. */
  corDestaque: string;
  /** Bloco "Informações adicionais". */
  corAdicionais: string;
}

/** Os mesmos valores são o padrão das colunas no banco (apps/api/src/db/schema.ts). */
export const CORES_PADRAO: CoresDocumento = { corDestaque: '#2340a0', corAdicionais: '#b3261e' };

export const PALETA_DOCUMENTO = [
  { nome: 'Azul', cor: '#2340a0' },
  { nome: 'Vermelho', cor: '#b3261e' },
  { nome: 'Verde', cor: '#1f7a4a' },
  { nome: 'Laranja', cor: '#b85410' },
  { nome: 'Roxo', cor: '#6b2fa0' },
  { nome: 'Petróleo', cor: '#0f6b78' },
  { nome: 'Preto', cor: '#22262c' },
];

const corSchema = z.string().trim().toLowerCase().regex(/^#[0-9a-f]{6}$/, 'Use o formato #2340a0');
export const coresSchema = z.object({ corDestaque: corSchema, corAdicionais: corSchema });

/** Cor que quase some no papel branco (contraste menor que 3:1). */
export function corClaraDemais(cor: string) {
  if (!corSchema.safeParse(cor).success) return false;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(cor.trim().slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 3;
}
