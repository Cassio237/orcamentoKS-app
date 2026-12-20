import { ImageOff } from 'lucide-react';
import { urlArquivo } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Foto pequena de um produto nas listas. */
export function Miniatura({ foto, className }: { foto: string | null; className?: string }) {
  const base = cn('size-11 shrink-0 rounded border border-linha', className);
  return foto ? (
    <img src={urlArquivo(foto)} alt="" loading="lazy" className={cn(base, 'object-cover')} />
  ) : (
    <span className={cn(base, 'grid place-items-center bg-fundo/50 text-suave/60')} aria-hidden>
      <ImageOff className="size-4" />
    </span>
  );
}
