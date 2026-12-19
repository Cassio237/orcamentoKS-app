/** Escapa os curingas do LIKE/ILIKE para buscar o texto literal digitado pelo usuário. */
export const escaparLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
