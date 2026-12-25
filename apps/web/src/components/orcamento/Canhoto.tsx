import type { ReactNode } from 'react';
import { formatarMoeda } from '@orcamentoks/shared';

/** O "canhoto" do talão: total sempre visível enquanto o orçamento é montado. */
export function Canhoto({ numero, subtotal, desconto, total, children }: { numero: string; subtotal: number; desconto: number; total: number; children: ReactNode }) {
  return (
    <aside className="lg:sticky lg:top-8" aria-label="Resumo do orçamento">
      <div className="rounded-t-lg bg-superficie px-5 pt-5 pb-4 shadow-[0_1px_0_var(--color-linha)]">
        <p className="text-sm text-suave">
          Orçamento <span className="num font-medium text-texto">nº {numero}</span>
        </p>
        <dl className="mt-4 space-y-1.5 text-corpo">
          <div className="flex justify-between">
            <dt className="text-suave">Serviços e peças</dt>
            <dd className="num">{formatarMoeda(subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-suave">Desconto</dt>
            <dd className="num">{desconto > 0 ? `− ${formatarMoeda(desconto)}` : formatarMoeda(0)}</dd>
          </div>
        </dl>
        <div className="mt-4 border-t-2 border-dashed border-linha pt-3">
          <p className="text-sm text-suave">Total</p>
          <p className="num text-total leading-none font-semibold tracking-[-0.02em] text-carbono [font-stretch:90%]" aria-live="polite">
            {formatarMoeda(total)}
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-2">{children}</div>
      </div>
      <div className="picote rotate-180 bg-superficie" aria-hidden />
    </aside>
  );
}
