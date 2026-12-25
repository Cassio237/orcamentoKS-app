import { Moon, Sun } from 'lucide-react';
import { useTema } from '@/lib/tema';

/** Troca de tema na tela de entrada, sobre o fundo grafite. Depois de entrar, a troca fica em Configurações. */
export function BotaoTema() {
  const { tema, alternar } = useTema();
  const escuro = tema === 'escuro';
  const rotulo = escuro ? 'Usar tema claro' : 'Usar tema escuro';
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={rotulo}
      title={rotulo}
      className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-pequeno text-white/70 transition-colors hover:bg-white/8 hover:text-white"
    >
      {escuro ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
      {escuro ? 'Tema claro' : 'Tema escuro'}
    </button>
  );
}
