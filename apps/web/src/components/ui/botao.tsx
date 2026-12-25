import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo';
type Tamanho = 'md' | 'sm' | 'icone';

const variantes: Record<Variante, string> = {
  primario: 'bg-carbono text-sobre-cor hover:bg-carbono-escuro shadow-[inset_0_-2px_0_rgba(0,0,0,.18)]',
  secundario: 'bg-superficie text-texto border border-linha hover:border-suave',
  fantasma: 'text-suave hover:text-texto hover:bg-texto/8',
  perigo: 'bg-perigo text-sobre-cor hover:brightness-95',
};
const tamanhos: Record<Tamanho, string> = {
  md: 'h-11 px-5 text-corpo gap-2',
  sm: 'h-9 px-3.5 text-sm gap-1.5',
  icone: 'size-10 justify-center',
};

export interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  tamanho?: Tamanho;
  carregando?: boolean;
}

export const Botao = forwardRef<HTMLButtonElement, BotaoProps>(
  ({ variante = 'primario', tamanho = 'md', carregando, disabled, className, children, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || carregando}
      className={cn(
        'inline-flex shrink-0 items-center rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-55',
        variantes[variante],
        tamanhos[tamanho],
        className,
      )}
      {...props}
    >
      {carregando && <Loader2 className="size-[18px] animate-spin" aria-hidden />}
      {children}
    </button>
  ),
);
Botao.displayName = 'Botao';
