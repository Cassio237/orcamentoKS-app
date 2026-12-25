import { CORES_PADRAO, PALETA_DOCUMENTO, corClaraDemais, type CoresDocumento } from '@orcamentoks/shared';
import { cn } from '@/lib/utils';
import { Botao } from '@/components/ui/botao';

const opcoes = [
  { campo: 'corDestaque', rotulo: 'Número e valor total', exemplo: 'nº 1010   R$ 1.250,00' },
  { campo: 'corAdicionais', rotulo: 'Informações adicionais', exemplo: 'Informações adicionais' },
] as const;

/** Escolha das cores do documento. A folha acompanha a escolha; só vale para todos depois de salvar. */
export function PainelCores({ cores, alterado, salvando, aoMudar, aoSalvar, aoCancelar }: {
  cores: CoresDocumento;
  alterado: boolean;
  salvando: boolean;
  aoMudar: (c: CoresDocumento) => void;
  aoSalvar: () => void;
  aoCancelar: () => void;
}) {
  return (
    <section aria-label="Cores do documento" className="no-print mx-auto mb-4 max-w-[860px] rounded-lg border border-linha bg-superficie p-4">
      <div className="grid gap-5 sm:grid-cols-2">
        {opcoes.map(({ campo, rotulo, exemplo }) => {
          const atual = cores[campo];
          return (
            <fieldset key={campo} disabled={salvando} className="min-w-0">
              <legend className="mb-2 text-corpo font-semibold">{rotulo}</legend>
              <div className="flex flex-wrap items-center gap-2">
                {PALETA_DOCUMENTO.map((p) => (
                  <button
                    key={p.cor}
                    type="button"
                    title={p.nome}
                    aria-label={`${rotulo}: ${p.nome}`}
                    aria-pressed={atual === p.cor}
                    onClick={() => aoMudar({ ...cores, [campo]: p.cor })}
                    className={cn('size-8 rounded-full border border-linha', atual === p.cor && 'ring-2 ring-texto ring-offset-2 ring-offset-superficie')}
                    style={{ backgroundColor: p.cor }}
                  />
                ))}
                <label className="ml-1 flex items-center gap-2 text-pequeno text-suave">
                  <input
                    type="color"
                    aria-label={`${rotulo}: outra cor`}
                    value={atual}
                    onChange={(e) => aoMudar({ ...cores, [campo]: e.target.value })}
                    className="h-8 w-11 cursor-pointer rounded border border-linha bg-superficie p-0.5"
                  />
                  Outra cor
                </label>
              </div>
              <p className="mt-3 rounded bg-white px-3 py-2 font-semibold whitespace-pre" style={{ color: atual }}>{exemplo}</p>
              {corClaraDemais(atual) && <p className="mt-1 text-pequeno text-perigo">Essa cor é clara demais e pode não aparecer no papel.</p>}
            </fieldset>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-linha pt-4">
        <p className="mr-auto text-pequeno text-suave">Vale para todos os orçamentos e relatórios da empresa.</p>
        <Botao variante="fantasma" tamanho="sm" disabled={salvando} onClick={() => aoMudar(CORES_PADRAO)}>Voltar ao padrão</Botao>
        <Botao variante="secundario" tamanho="sm" disabled={salvando} onClick={aoCancelar}>{alterado ? 'Cancelar' : 'Fechar'}</Botao>
        <Botao tamanho="sm" carregando={salvando} disabled={!alterado} onClick={aoSalvar}>Salvar cores</Botao>
      </div>
    </section>
  );
}
