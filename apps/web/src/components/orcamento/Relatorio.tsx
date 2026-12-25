import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, ImageOff, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { RELATORIO_MAX_FOTOS, type Orcamento, type RelatorioFoto, type RelatorioTecnico } from '@orcamentoks/shared';
import { mensagemErro } from '@/lib/api';
import { useAlterarRelatorio, useArquivo, useRelatorio } from '@/lib/consultas';
import { prepararFoto } from '@/lib/imagem';
import { cn } from '@/lib/utils';
import { useUrlBlob } from '@/hooks/useUrlBlob';
import { Botao } from '@/components/ui/botao';
import { Campo, Input, Textarea } from '@/components/ui/campos';
import { Confirmar } from '@/components/ui/dialogo';
import { Carregando, Vazio } from '@/components/ui/diversos';

/** Salva o que ainda está só na tela. */
type SalvarRef = Ref<() => Promise<unknown>>;

/** Aba "Relatório técnico": o formulário. O documento é o PDF gerado pela API. */
export function Relatorio({ orcamento, salvarRef }: { orcamento: Orcamento; salvarRef: SalvarRef }) {
  const q = useRelatorio(orcamento.id);
  if (q.isLoading) return <Carregando />;
  if (!q.data) return <Vazio titulo="Não foi possível abrir o relatório" acao={<Botao onClick={() => q.refetch()}>Tentar de novo</Botao>} />;
  return <Editor orcamento={orcamento} relatorio={q.data} salvarRef={salvarRef} />;
}

function Editor({ orcamento, relatorio, salvarRef }: { orcamento: Orcamento; relatorio: RelatorioTecnico; salvarRef: SalvarRef }) {
  const alterar = useAlterarRelatorio(orcamento.id);
  const [descricao, setDescricao] = useState(relatorio.descricao);
  const [enviando, setEnviando] = useState<{ atual: number; total: number } | null>(null);
  const [removendo, setRemovendo] = useState<RelatorioFoto | null>(null);
  const arquivos = useRef<HTMLInputElement>(null);
  const { fotos } = relatorio;
  const alterado = descricao.trim() !== relatorio.descricao;
  const vagas = RELATORIO_MAX_FOTOS - fotos.length;

  // Clicar em "Baixar PDF" tira o foco da legenda e começa a salvá-la: o PDF espera terminar
  const legendaSalvando = useRef<Promise<unknown>>(undefined);
  useImperativeHandle(salvarRef, () => async () => {
    await legendaSalvando.current;
    if (alterado) await alterar.texto.mutateAsync(descricao);
  });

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
      <div className="mx-auto flex max-w-[860px] flex-col gap-5">
        <section className="rounded-lg border border-linha bg-superficie p-5 sm:p-6">
          <Campo rotulo="Descrição detalhada do problema e do serviço" dica="Use “Baixar PDF” ou “Imprimir” com esta aba aberta para gerar o relatório.">
            {(p) => <Textarea {...p} rows={12} maxLength={20_000} value={descricao} onChange={(ev) => setDescricao(ev.target.value)} />}
          </Campo>
          <div className="mt-4 flex items-center justify-end gap-3">
            {alterado && <span className="text-pequeno text-suave">Alterações não salvas</span>}
            <Botao
              disabled={!alterado}
              carregando={alterar.texto.isPending}
              onClick={() => alterar.texto.mutate(descricao, { onSuccess: () => toast.success('Relatório salvo') })}
            >
              Salvar texto
            </Botao>
          </div>
        </section>

        <section className="rounded-lg border border-linha bg-superficie p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-destaque font-semibold">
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
                    <Legenda foto={f} aoSalvar={(legenda) => (legendaSalvando.current = alterar.legenda.mutateAsync({ id: f.id, legenda }).catch(() => {}))} />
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
      className="h-10 min-w-0 flex-1"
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
