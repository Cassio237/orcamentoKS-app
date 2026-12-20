import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, ImageOff, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { RELATORIO_MAX_FOTOS, type Orcamento, type RelatorioFoto, type RelatorioTecnico } from '@orcamentoks/shared';
import { mensagemErro } from '@/lib/api';
import { useAlterarRelatorio, useArquivo, useRelatorio } from '@/lib/consultas';
import { prepararFoto } from '@/lib/imagem';
import { cn } from '@/lib/utils';
import { useUrlBlob } from '@/hooks/useUrlBlob';
import { useAuth } from '@/lib/auth';
import { Botao } from '@/components/ui/botao';
import { Campo, Input, Textarea } from '@/components/ui/campos';
import { Confirmar } from '@/components/ui/dialogo';
import { Carregando, Vazio } from '@/components/ui/diversos';
import { TopoFolha, estiloFolha } from './Folha';

/** Aba "Relatório técnico": na tela é um formulário; na impressão sai como documento. */
export function Relatorio({ orcamento }: { orcamento: Orcamento }) {
  const q = useRelatorio(orcamento.id);
  if (q.isLoading) return <Carregando />;
  if (!q.data) return <Vazio titulo="Não foi possível abrir o relatório" acao={<Botao onClick={() => q.refetch()}>Tentar de novo</Botao>} />;
  return <Editor orcamento={orcamento} relatorio={q.data} />;
}

function Editor({ orcamento, relatorio }: { orcamento: Orcamento; relatorio: RelatorioTecnico }) {
  const alterar = useAlterarRelatorio(orcamento.id);
  const [descricao, setDescricao] = useState(relatorio.descricao);
  const [enviando, setEnviando] = useState<{ atual: number; total: number } | null>(null);
  const [removendo, setRemovendo] = useState<RelatorioFoto | null>(null);
  const arquivos = useRef<HTMLInputElement>(null);
  const { fotos } = relatorio;
  const alterado = descricao.trim() !== relatorio.descricao;
  const vagas = RELATORIO_MAX_FOTOS - fotos.length;

  // Avisa antes de fechar a aba do navegador com texto não salvo
  useEffect(() => {
    if (!alterado) return;
    const aviso = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [alterado]);

  const enviar = async (lista: File[]) => {
    if (lista.length > vagas) toast.error(`O relatório aceita até ${RELATORIO_MAX_FOTOS} fotos. Só as primeiras ${vagas} serão enviadas.`);
    const aEnviar = lista.slice(0, vagas);
    let enviadas = 0;
    for (const [i, a] of aEnviar.entries()) {
      setEnviando({ atual: i + 1, total: aEnviar.length });
      let foto: Blob;
      try {
        foto = await prepararFoto(a);
      } catch (err) {
        toast.error(mensagemErro(err));
        continue;
      }
      // Erro de envio já aparece pelo hook; segue para a próxima foto
      await alterar.enviarFoto.mutateAsync(foto).then(() => enviadas++, () => {});
    }
    setEnviando(null);
    if (enviadas) toast.success(enviadas === 1 ? 'Foto adicionada' : `${enviadas} fotos adicionadas`);
  };

  const mover = (i: number, para: number) => {
    const ids = fotos.map((f) => f.id);
    [ids[i], ids[para]] = [ids[para]!, ids[i]!];
    alterar.ordem.mutate(ids);
  };

  return (
    <>
      <div className="no-print mx-auto flex max-w-[860px] flex-col gap-5">
        <section className="rounded-lg border border-linha bg-white p-5 sm:p-6">
          <Campo rotulo="Descrição detalhada do problema e do serviço" dica="Use “Imprimir ou salvar PDF” com esta aba aberta para gerar o relatório.">
            {(p) => <Textarea {...p} rows={12} maxLength={20_000} value={descricao} onChange={(ev) => setDescricao(ev.target.value)} />}
          </Campo>
          <div className="mt-4 flex items-center justify-end gap-3">
            {alterado && <span className="text-[13px] text-suave">Alterações não salvas</span>}
            <Botao
              disabled={!alterado}
              carregando={alterar.texto.isPending}
              onClick={() => alterar.texto.mutate(descricao, { onSuccess: () => toast.success('Relatório salvo') })}
            >
              Salvar texto
            </Botao>
          </div>
        </section>

        <section className="rounded-lg border border-linha bg-white p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold">
              Fotos <span className="num text-sm font-normal text-suave">{fotos.length} de {RELATORIO_MAX_FOTOS}</span>
            </h2>
            <Botao variante="secundario" tamanho="sm" disabled={vagas <= 0} carregando={!!enviando} onClick={() => arquivos.current?.click()}>
              {!enviando && <ImagePlus className="size-4" aria-hidden />}
              {enviando ? `Enviando ${enviando.atual} de ${enviando.total}` : 'Adicionar fotos'}
            </Botao>
            <input
              ref={arquivos}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              aria-label="Fotos do relatório"
              hidden
              onChange={(ev) => {
                const lista = [...(ev.target.files ?? [])];
                ev.target.value = '';
                if (lista.length) void enviar(lista);
              }}
            />
          </div>
          {!fotos.length ? (
            <p className="py-4 text-suave">Nenhuma foto ainda. Elas são salvas assim que você escolhe.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {fotos.map((f, i) => (
                <li key={f.id} className="overflow-hidden rounded-md border border-linha">
                  <Foto foto={f} className="aspect-[4/3] w-full bg-fundo/50 object-contain" />
                  <div className="flex items-center gap-1 border-t border-linha p-2">
                    <Legenda foto={f} aoSalvar={(legenda) => alterar.legenda.mutate({ id: f.id, legenda })} />
                    <Botao variante="fantasma" tamanho="icone" disabled={i === 0 || alterar.ordem.isPending} onClick={() => mover(i, i - 1)} aria-label={`Mover foto ${i + 1} para antes`}><ArrowLeft className="size-4" /></Botao>
                    <Botao variante="fantasma" tamanho="icone" disabled={i === fotos.length - 1 || alterar.ordem.isPending} onClick={() => mover(i, i + 1)} aria-label={`Mover foto ${i + 1} para depois`}><ArrowRight className="size-4" /></Botao>
                    <Botao variante="fantasma" tamanho="icone" onClick={() => setRemovendo(f)} aria-label={`Excluir foto ${i + 1}`} className="hover:text-perigo"><Trash2 className="size-4" /></Botao>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <FolhaRelatorio orcamento={orcamento} descricao={descricao} fotos={fotos} />

      <Confirmar
        aberto={!!removendo}
        aoMudar={(a) => !a && setRemovendo(null)}
        titulo="Excluir esta foto?"
        descricao="Esta ação não pode ser desfeita."
        acao="Excluir foto"
        carregando={alterar.excluirFoto.isPending}
        aoConfirmar={() => alterar.excluirFoto.mutate(removendo!.id, { onSuccess: () => setRemovendo(null) })}
      />
    </>
  );
}

/** Salva ao sair do campo ou apertar Enter. */
function Legenda({ foto, aoSalvar }: { foto: RelatorioFoto; aoSalvar: (legenda: string) => void }) {
  const [valor, setValor] = useState(foto.legenda);
  return (
    <Input
      aria-label="Legenda da foto"
      placeholder="Legenda"
      maxLength={300}
      className="h-9 min-w-0 flex-1"
      value={valor}
      onChange={(ev) => setValor(ev.target.value)}
      onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
      onBlur={() => valor.trim() !== foto.legenda && aoSalvar(valor.trim())}
    />
  );
}

function Foto({ foto, className }: { foto: RelatorioFoto; className?: string }) {
  const q = useArquivo(foto.arquivo);
  const url = useUrlBlob(q.data);
  if (url) return <img src={url} alt={foto.legenda || 'Foto do relatório'} className={className} />;
  return (
    <div className={cn(className, 'grid place-items-center text-suave')}>
      {q.isError ? <ImageOff className="size-6" aria-label="Não foi possível carregar a foto" /> : <Loader2 className="size-6 animate-spin" aria-label="Carregando foto" />}
    </div>
  );
}

/** Só aparece na impressão. */
function FolhaRelatorio({ orcamento: o, descricao, fotos }: { orcamento: Orcamento; descricao: string; fotos: RelatorioFoto[] }) {
  const { empresa } = useAuth();
  return (
    <article className={cn(estiloFolha, 'hidden print:block')}>
      <TopoFolha orcamento={o} titulo="Relatório técnico do orçamento" mostrarValidade={false} />
      {descricao.trim() && (
        <section className="py-5 text-sm">
          <h2 className="mb-1 font-semibold">Descrição</h2>
          <p className="whitespace-pre-line">{descricao.trim()}</p>
        </section>
      )}
      {fotos.length > 0 && (
        <section className="py-5 text-sm">
          <h2 className="mb-3 font-semibold">Fotos</h2>
          <div className="grid grid-cols-2 gap-4">
            {fotos.map((f) => (
              <figure key={f.id} className="break-inside-avoid">
                <Foto foto={f} className="h-[75mm] w-full border border-linha object-contain" />
                {f.legenda && <figcaption className="mt-1 text-[13px] text-suave">{f.legenda}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}
      <footer className="mt-14 break-inside-avoid text-center text-[13px] text-suave">
        <div className="mx-auto w-1/2 border-t border-grafite pt-2">{empresa?.responsavel || empresa?.nome}</div>
      </footer>
    </article>
  );
}
