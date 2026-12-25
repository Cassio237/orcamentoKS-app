import { useSyncExternalStore } from 'react';

/**
 * Tema claro ou escuro. Sem escolha salva, segue o sistema do computador ou do celular.
 * public/tema.js aplica a classe antes da página aparecer, para não piscar branco.
 */
export type Tema = 'claro' | 'escuro';

const CHAVE = 'orcamentoks.tema';
const midia = window.matchMedia('(prefers-color-scheme: dark)');
const ouvintes = new Set<() => void>();

const salvo = (): Tema | null => {
  const v = localStorage.getItem(CHAVE);
  return v === 'claro' || v === 'escuro' ? v : null;
};
const atual = (): Tema => salvo() ?? (midia.matches ? 'escuro' : 'claro');

function aplicar() {
  document.documentElement.classList.toggle('escuro', atual() === 'escuro');
  ouvintes.forEach((o) => o());
}

midia.addEventListener('change', () => !salvo() && aplicar());
// Outra aba trocou o tema
window.addEventListener('storage', (e) => e.key === CHAVE && aplicar());

const ouvir = (o: () => void) => {
  ouvintes.add(o);
  return () => void ouvintes.delete(o);
};

export function useTema() {
  const tema = useSyncExternalStore(ouvir, atual);
  const definir = (t: Tema) => {
    localStorage.setItem(CHAVE, t);
    aplicar();
  };
  return { tema, definir, alternar: () => definir(tema === 'escuro' ? 'claro' : 'escuro') };
}
