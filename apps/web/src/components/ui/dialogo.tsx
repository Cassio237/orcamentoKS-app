import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Botao } from './botao';

interface DialogoProps {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  titulo: string;
  descricao?: string;
  largura?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

export function Dialogo({ aberto, aoMudar, titulo, descricao, largura = 'md', children }: DialogoProps) {
  return (
    <D.Root open={aberto} onOpenChange={aoMudar}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-grafite/50 data-[state=open]:animate-[fade_120ms_ease-out]" />
        <D.Content
          className={cn(
            'fixed top-[6vh] left-1/2 z-50 max-h-[88vh] w-[calc(100vw-1.5rem)] -translate-x-1/2 overflow-y-auto rounded-lg bg-superficie p-6 shadow-[0_24px_60px_-12px_rgba(34,38,44,.45)] focus:outline-none',
            { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }[largura],
          )}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <D.Title className="text-lg font-semibold">{titulo}</D.Title>
              {descricao ? (
                <D.Description className="mt-1 text-sm text-suave">{descricao}</D.Description>
              ) : (
                <D.Description className="sr-only">{titulo}</D.Description>
              )}
            </div>
            <D.Close asChild>
              <Botao variante="fantasma" tamanho="icone" aria-label="Fechar" className="-mt-1 -mr-2">
                <X className="size-5" />
              </Botao>
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

interface ConfirmarProps {
  aberto: boolean;
  aoMudar: (a: boolean) => void;
  titulo: string;
  descricao: string;
  acao: string;
  carregando?: boolean;
  variante?: 'perigo' | 'primario';
  aoConfirmar: () => void;
  children?: ReactNode;
}

export function Confirmar({ aberto, aoMudar, titulo, descricao, acao, carregando, variante = 'perigo', aoConfirmar, children }: ConfirmarProps) {
  return (
    <Dialogo aberto={aberto} aoMudar={aoMudar} titulo={titulo} descricao={descricao} largura="sm">
      {children}
      <div className="flex justify-end gap-2">
        <Botao variante="secundario" onClick={() => aoMudar(false)}>
          Cancelar
        </Botao>
        <Botao variante={variante} carregando={carregando} onClick={aoConfirmar}>
          {acao}
        </Botao>
      </div>
    </Dialogo>
  );
}
