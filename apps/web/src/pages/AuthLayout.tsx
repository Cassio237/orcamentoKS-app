import type { ReactNode } from 'react';
import { BotaoTema } from '@/components/BotaoTema';

/** Tela de entrada: uma "folha de talão" sobre o fundo grafite. */
export function AuthLayout({ titulo, subtitulo, children, rodape }: { titulo: string; subtitulo: string; children: ReactNode; rodape: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-start justify-center bg-barra px-4 py-[8vh]">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex items-center justify-between gap-3">
          <p className="text-destaque font-semibold text-white [font-stretch:88%]">OrçamentoKS</p>
          <BotaoTema />
        </div>
        <div className="rounded-t-lg bg-superficie px-7 pt-7 pb-6 sm:px-8">
          <h1 className="text-2xl font-semibold tracking-[-0.01em]">{titulo}</h1>
          <p className="mt-1 mb-6 text-suave">{subtitulo}</p>
          {children}
        </div>
        <div className="picote rotate-180 bg-superficie [--color-fundo:var(--color-barra)]" aria-hidden />
        <div className="mt-5 text-center text-sm text-white/70">{rodape}</div>
      </div>
    </div>
  );
}
