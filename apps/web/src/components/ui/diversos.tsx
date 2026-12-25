import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { STATUS_LABEL, type StatusOrcamento } from '@orcamentoks/shared';
import { cn } from '@/lib/utils';
import { Botao } from './botao';
import { Input } from './campos';

const coresStatus: Record<StatusOrcamento, string> = {
  RASCUNHO: 'bg-fundo text-suave ring-linha',
  ENVIADO: 'bg-carbono-claro text-carbono ring-carbono/25',
  APROVADO: 'bg-marca/30 text-marca-texto ring-marca',
  RECUSADO: 'bg-perigo/10 text-perigo ring-perigo/30',
  CONCLUIDO: 'bg-ok/10 text-ok ring-ok/30',
};

export function SeloStatus({ status, className }: { status: StatusOrcamento; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded px-2.5 py-0.5 text-pequeno font-medium ring-1 ring-inset', coresStatus[status], className)}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex items-center gap-2 py-16 text-suave" role="status">
      <Loader2 className="size-5 animate-spin" aria-hidden /> {texto}
    </div>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-linha bg-superficie/50 px-6 py-12">
      <p className="font-semibold">{titulo}</p>
      {texto && <p className="mt-1 max-w-prose text-suave">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

export function Busca({ valor, aoMudar, placeholder, className }: { valor: string; aoMudar: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-suave" aria-hidden />
      <Input type="search" value={valor} onChange={(e) => aoMudar(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="pl-11" />
    </div>
  );
}

export function Paginacao({ pagina, total, porPagina, aoMudar }: { pagina: number; total: number; porPagina: number; aoMudar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas <= 1) return null;
  return (
    <nav className="mt-4 flex items-center justify-between text-sm text-suave" aria-label="Paginação">
      <span className="num">
        Página {pagina} de {paginas} ({total} registros)
      </span>
      <div className="flex gap-1">
        <Botao variante="secundario" tamanho="sm" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)} aria-label="Página anterior">
          <ChevronLeft className="size-4" />
        </Botao>
        <Botao variante="secundario" tamanho="sm" disabled={pagina >= paginas} onClick={() => aoMudar(pagina + 1)} aria-label="Próxima página">
          <ChevronRight className="size-4" />
        </Botao>
      </div>
    </nav>
  );
}

/** Cabeçalho de página: título à esquerda, ações à direita. */
export function Cabecalho({ titulo, descricao, children }: { titulo: string; descricao?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-titulo leading-tight font-semibold tracking-[-0.01em] [font-stretch:92%]">{titulo}</h1>
        {descricao && <p className="mt-1 text-suave">{descricao}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

/** Tabela base: usada nas listagens (não usamos grades de cards). */
export function Tabela({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto rounded-lg border border-linha bg-superficie', className)}>
      <table className="w-full text-left text-corpo [&_td]:px-4 [&_td]:py-3.5 [&_th]:px-4 [&_th]:py-3 [&_th]:text-pequeno [&_th]:font-medium [&_th]:text-suave [&_thead]:border-b [&_thead]:border-linha [&_thead]:bg-fundo/50 [&_tbody_tr]:border-b [&_tbody_tr]:border-linha/70 [&_tbody_tr:last-child]:border-0">
        {children}
      </table>
    </div>
  );
}
