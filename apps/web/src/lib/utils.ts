import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** "2026-12-15" -> "15/12/2026" (sem conversão de fuso). */
export const formatarData = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
};

export const formatarQtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
