import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const estiloCampo =
  'w-full rounded-md border border-linha bg-superficie px-3 text-corpo text-texto placeholder:text-suave/70 transition-colors hover:border-suave/60 focus:border-carbono focus:outline-none focus:ring-2 focus:ring-carbono/20 disabled:bg-fundo read-only:bg-fundo/60 aria-[invalid=true]:border-perigo';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(estiloCampo, 'h-11', className)} {...p} />
));
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(estiloCampo, 'min-h-24 py-2.5 leading-snug', className)} {...p} />
));
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} className={cn(estiloCampo, 'h-11 pr-8', className)} {...p} />
));
Select.displayName = 'Select';

interface CampoProps {
  rotulo: string;
  erro?: string;
  dica?: string;
  className?: string;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}

/** Rótulo + campo + mensagem de erro, com ids de acessibilidade ligados. */
export function Campo({ rotulo, erro, dica, className, children }: CampoProps) {
  const id = useId();
  const idMsg = `${id}-msg`;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-pequeno font-medium text-suave">
        {rotulo}
      </label>
      {children({ id, 'aria-invalid': !!erro, 'aria-describedby': erro || dica ? idMsg : undefined })}
      {(erro || dica) && (
        <p id={idMsg} className={cn('text-pequeno', erro ? 'text-perigo' : 'text-suave')}>
          {erro ?? dica}
        </p>
      )}
    </div>
  );
}
