export const formatarData = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
};

export const formatarQtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });

/** Aceita "12,50" ou "12.50" (teclado brasileiro usa vírgula). */
export const paraNumero = (v: unknown) => {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(/\./g, (m, i, str) => (str.includes(',') ? '' : m)).replace(',', '.');
  return s === '' ? 0 : Number(s);
};

/** Número para mostrar num campo de texto (vírgula decimal). */
export const numeroParaCampo = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === '' ? '' : String(n).replace('.', ',');

export const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
