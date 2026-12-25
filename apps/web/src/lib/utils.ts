import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Tamanhos de texto criados no index.css. Sem esta lista, "text-corpo" seria tratado como cor
// e apagaria a cor do texto (ex.: o texto branco do botão azul).
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['mini', 'pequeno', 'corpo', 'destaque', 'titulo', 'total'] } },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** "2026-12-15" -> "15/12/2026" (sem conversão de fuso). */
export const formatarData = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
};

export const formatarQtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
