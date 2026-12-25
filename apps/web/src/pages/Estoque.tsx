import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { History, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { ajusteEstoqueSchema, formatarCodigos, formatarMoeda, itemEstoqueSchema, type ItemEstoque, type ItemEstoqueInput } from '@orcamentoks/shared';
import type { z } from 'zod';
import { useAjustarEstoque, useEstoque, useExcluirItemEstoque, useFotoItemEstoque, useMovimentacoes, useSalvarItemEstoque, type Movimentacao } from '@/lib/consultas';
import { mensagemErro, urlArquivo } from '@/lib/api';
import { aplicarErrosApi } from '@/lib/formulario';
import { prepararFoto } from '@/lib/imagem';
import { useDebounce } from '@/hooks/useDebounce';
import { useUrlBlob } from '@/hooks/useUrlBlob';
import { cn, formatarQtd } from '@/lib/utils';
import { Botao } from '@/components/ui/botao';
import { Campo, Input, Textarea } from '@/components/ui/campos';
import { Confirmar, Dialogo } from '@/components/ui/dialogo';
import { ImportarPlanilha } from '@/components/ImportarPlanilha';
import { Miniatura } from '@/components/ui/miniatura';
import { Busca, Cabecalho, Carregando, Paginacao, Tabela, Vazio } from '@/components/ui/diversos';

export function Estoque() {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const buscaD = useDebounce(busca);
  const q = useEstoque({ busca: buscaD, pagina, porPagina: 25 });
  const excluir = useExcluirItemEstoque();
  const [editando, setEditando] = useState<ItemEstoque | 'novo' | null>(null);
  const [ajustando, setAjustando] = useState<ItemEstoque | null>(null);
  const [historico, setHistorico] = useState<ItemEstoque | null>(null);
  const [removendo, setRemovendo] = useState<ItemEstoque | null>(null);

  return (
    <>
      <Cabecalho titulo="Estoque" descricao="Peças aprovadas em orçamentos ficam reservadas; ao concluir o serviço, saem do estoque.">
        <ImportarPlanilha tipo="peca" />
        <Botao onClick={() => setEditando('novo')}>
          <Plus className="size-4" aria-hidden /> Novo item
        </Botao>
      </Cabecalho>

      <Busca valor={busca} aoMudar={(v) => { setBusca(v); setPagina(1); }} placeholder="Buscar por nome ou código" className="mb-4 max-w-md" />

      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        busca ? (
          <Vazio titulo="Nenhum item encontrado" />
        ) : (
          <Vazio titulo="Nenhum item no estoque ainda" texto="Cadastre as peças que você usa para escolhê-las direto no orçamento." acao={<Botao onClick={() => setEditando('novo')}>Cadastrar item</Botao>} />
        )
      ) : (
        <>
          <Tabela>
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Preço</th>
                <th className="text-right">Em estoque</th>
                <th className="text-right">Reservado</th>
                <th className="text-right">Disponível</th>
                <th className="w-40"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {q.data.dados.map((i) => (
                <tr key={i.id}>
                  <td>
                    <div className="flex min-w-52 items-center gap-3">
                      <Miniatura foto={i.foto} />
                      <div className="min-w-0">
                        <span className="block font-medium">{i.nome}</span>
                        <span className="text-pequeno text-suave">{formatarCodigos(i)}</span>
                      </div>
                    </div>
                  </td>
                  <td className="num text-right">{formatarMoeda(i.precoUnitario)}</td>
                  <td className="num text-right">{formatarQtd(i.quantidadeEstoque)} {i.unidade}</td>
                  <td className="num text-right text-suave">{formatarQtd(i.quantidadeReservada)}</td>
                  <td className={cn('num text-right font-semibold', i.quantidadeDisponivel <= 0 && 'text-perigo')}>{formatarQtd(i.quantidadeDisponivel)}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Botao variante="secundario" tamanho="sm" onClick={() => setAjustando(i)}>Ajustar</Botao>
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setHistorico(i)} aria-label={`Histórico de ${i.nome}`}><History className="size-4" /></Botao>
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setEditando(i)} aria-label={`Editar ${i.nome}`}><Pencil className="size-4" /></Botao>
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setRemovendo(i)} aria-label={`Excluir ${i.nome}`} className="hover:text-perigo"><Trash2 className="size-4" /></Botao>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
          <Paginacao pagina={pagina} total={q.data.total} porPagina={25} aoMudar={setPagina} />
        </>
      )}

      {editando && <FormItem item={editando === 'novo' ? undefined : editando} aoFechar={() => setEditando(null)} />}
      {ajustando && <FormAjuste item={ajustando} aoFechar={() => setAjustando(null)} />}
      {historico && <Historico item={historico} aoFechar={() => setHistorico(null)} />}

      <Confirmar
        aberto={!!removendo}
        aoMudar={(a) => !a && setRemovendo(null)}
        titulo={`Excluir ${removendo?.nome}?`}
        descricao="Orçamentos que usam esta peça mantêm o nome e o valor, mas deixam de ter vínculo com o estoque."
        acao="Excluir item"
        carregando={excluir.isPending}
        aoConfirmar={() => excluir.mutate(removendo!.id, { onSuccess: () => { toast.success('Item excluído'); setRemovendo(null); } })}
      />
    </>
  );
}

function FormItem({ item, aoFechar }: { item?: ItemEstoque; aoFechar: () => void }) {
  const salvar = useSalvarItemEstoque();
  const salvarFoto = useFotoItemEstoque();
  // undefined: sem mudança; null: remover a atual; Blob: enviar ao salvar
  const [foto, setFoto] = useState<Blob | null | undefined>();
  const f = useForm<ItemEstoqueInput>({
    resolver: zodResolver(itemEstoqueSchema),
    defaultValues: item
      ? { nome: item.nome, codigo: item.codigo, codigoExterno: item.codigoExterno, informacoes: item.informacoes, unidade: item.unidade, precoUnitario: item.precoUnitario, quantidadeEstoque: 0 /* ignorada na edição; pode estar negativa */ }
      : { nome: '', codigo: '', codigoExterno: '', informacoes: '', unidade: 'UN', precoUnitario: '', quantidadeEstoque: 0 },
  });
  const e = f.formState.errors;
  const enviar = f.handleSubmit(async (dados) => {
    try {
      const salvo = await salvar.mutateAsync({ id: item?.id, dados });
      try {
        if (foto || (foto === null && item?.foto)) await salvarFoto.mutateAsync({ id: salvo.id, foto });
        toast.success(item ? 'Item atualizado' : 'Item cadastrado');
      } catch (err) {
        // O item já foi salvo: fecha mesmo assim, para não cadastrar de novo ao repetir
        toast.error(`O item foi salvo, mas a foto não foi atualizada: ${mensagemErro(err)}`);
      }
      aoFechar();
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });
  return (
    <Dialogo aberto aoMudar={(a) => !a && aoFechar()} titulo={item ? 'Editar item' : 'Novo item de estoque'}>
      <form onSubmit={enviar} noValidate className="grid gap-4 sm:grid-cols-6">
        <FotoItem atual={item?.foto ?? null} nova={foto} aoMudar={setFoto} />
        <Campo rotulo="Nome" erro={e.nome?.message} className="sm:col-span-6">
          {(p) => <Input {...p} autoFocus {...f.register('nome')} />}
        </Campo>
        <Campo rotulo="Código interno" erro={e.codigo?.message} dica={item ? undefined : 'Vazio: gerado automaticamente'} className="sm:col-span-3">
          {(p) => <Input {...p} {...f.register('codigo')} />}
        </Campo>
        <Campo rotulo="Código externo" erro={e.codigoExterno?.message} dica="Do fabricante ou fornecedor" className="sm:col-span-3">
          {(p) => <Input {...p} {...f.register('codigoExterno')} />}
        </Campo>
        <Campo rotulo="Preço unitário (R$)" erro={e.precoUnitario?.message} className="sm:col-span-3">
          {(p) => <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" className="num" {...f.register('precoUnitario')} />}
        </Campo>
        <Campo rotulo="Unidade" erro={e.unidade?.message} dica="UN, KG, M, L…" className="sm:col-span-3">
          {(p) => <Input {...p} maxLength={10} {...f.register('unidade')} />}
        </Campo>
        {!item && (
          <Campo rotulo="Quantidade inicial" erro={e.quantidadeEstoque?.message} className="sm:col-span-3">
            {(p) => <Input {...p} type="number" min={0} step="any" inputMode="decimal" className="num" {...f.register('quantidadeEstoque')} />}
          </Campo>
        )}
        <Campo rotulo="Informações" erro={e.informacoes?.message} className="sm:col-span-6">
          {(p) => <Textarea {...p} rows={3} placeholder="Medidas, aplicação, fornecedor…" {...f.register('informacoes')} />}
        </Campo>
        {item && <p className="text-sm text-suave sm:col-span-6">Para mudar a quantidade, use “Ajustar” na lista. Assim fica registrado no histórico.</p>}
        <div className="flex justify-end gap-2 sm:col-span-6">
          <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao type="submit" carregando={f.formState.isSubmitting}>{item ? 'Salvar alterações' : 'Cadastrar item'}</Botao>
        </div>
      </form>
    </Dialogo>
  );
}

function FotoItem({ atual, nova, aoMudar }: { atual: string | null; nova: Blob | null | undefined; aoMudar: (f: Blob | null) => void }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const urlNova = useUrlBlob(nova);
  const url = nova === undefined ? urlArquivo(atual) : urlNova;
  return (
    <div className="flex items-center gap-4 sm:col-span-6">
      <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-md border border-linha bg-fundo/40 text-suave">
        {url ? <img src={url} alt="Foto do item" className="size-full object-cover" /> : <ImagePlus className="size-6" aria-hidden />}
      </div>
      <div className="flex flex-wrap gap-2">
        <Botao variante="secundario" tamanho="sm" onClick={() => arquivo.current?.click()}>{url ? 'Trocar foto' : 'Adicionar foto'}</Botao>
        {url && <Botao variante="fantasma" tamanho="sm" onClick={() => aoMudar(null)}>Remover</Botao>}
      </div>
      <input
        ref={arquivo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Foto do item"
        hidden
        onChange={async (ev) => {
          const a = ev.target.files?.[0];
          ev.target.value = '';
          if (!a) return;
          try {
            aoMudar(await prepararFoto(a));
          } catch (err) {
            toast.error(mensagemErro(err));
          }
        }}
      />
    </div>
  );
}

function FormAjuste({ item, aoFechar }: { item: ItemEstoque; aoFechar: () => void }) {
  const ajustar = useAjustarEstoque();
  const [direcao, setDirecao] = useState<'entrada' | 'saida'>('entrada');
  const f = useForm<z.input<typeof ajusteEstoqueSchema>>({ defaultValues: { delta: '', motivo: '' } });
  const enviar = f.handleSubmit(async (d) => {
    const qtd = Math.abs(Number(d.delta));
    if (!qtd) return f.setError('delta', { message: 'Informe a quantidade' });
    try {
      await ajustar.mutateAsync({ id: item.id, delta: direcao === 'entrada' ? qtd : -qtd, motivo: d.motivo ?? '' });
      toast.success('Estoque ajustado');
      aoFechar();
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });
  return (
    <Dialogo aberto aoMudar={(a) => !a && aoFechar()} titulo={`Ajustar estoque de ${item.nome}`} descricao={`Hoje: ${formatarQtd(item.quantidadeEstoque)} ${item.unidade} em estoque, ${formatarQtd(item.quantidadeReservada)} reservado.`} largura="sm">
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de ajuste">
          {(['entrada', 'saida'] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={direcao === d} onClick={() => setDirecao(d)}
              className={cn('rounded-md border px-3 py-2 text-sm font-medium', direcao === d ? 'border-grafite bg-grafite text-white' : 'border-linha hover:border-suave')}>
              {d === 'entrada' ? 'Entrada (compra, devolução)' : 'Saída (perda, uso interno)'}
            </button>
          ))}
        </div>
        <Campo rotulo={`Quantidade (${item.unidade})`} erro={f.formState.errors.delta?.message}>
          {(p) => <Input {...p} type="number" min={0} step="any" inputMode="decimal" autoFocus className="num" {...f.register('delta')} />}
        </Campo>
        <Campo rotulo="Motivo (opcional)" erro={f.formState.errors.motivo?.message}>
          {(p) => <Input {...p} placeholder="Ex.: NF 1234" {...f.register('motivo')} />}
        </Campo>
        <div className="flex justify-end gap-2">
          <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao type="submit" carregando={f.formState.isSubmitting}>Registrar {direcao}</Botao>
        </div>
      </form>
    </Dialogo>
  );
}

const rotuloMov: Record<Movimentacao['tipo'], string> = { AJUSTE: 'Ajuste', RESERVA: 'Reserva', LIBERACAO: 'Reserva liberada', BAIXA: 'Baixa' };

function Historico({ item, aoFechar }: { item: ItemEstoque; aoFechar: () => void }) {
  const q = useMovimentacoes(item.id);
  return (
    <Dialogo aberto aoMudar={(a) => !a && aoFechar()} titulo={`Histórico de ${item.nome}`} largura="lg">
      {q.isLoading ? <Carregando /> : !q.data?.length ? <p className="py-6 text-suave">Nenhuma movimentação registrada.</p> : (
        <Tabela>
          <thead><tr><th>Data</th><th>Movimento</th><th className="text-right">Qtd.</th><th>Origem</th></tr></thead>
          <tbody>
            {q.data.map((m) => (
              <tr key={m.id}>
                <td className="num whitespace-nowrap">{new Date(m.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td>{rotuloMov[m.tipo]}</td>
                <td className={cn('num text-right', m.quantidade < 0 && 'text-perigo')}>{m.quantidade > 0 && m.tipo !== 'RESERVA' && m.tipo !== 'LIBERACAO' ? '+' : ''}{formatarQtd(m.quantidade)}</td>
                <td className="text-suave">
                  {m.orcamento ? <Link to={`/orcamentos/${m.orcamento.id}`} className="text-carbono hover:underline" onClick={aoFechar}>Orçamento nº {m.orcamento.numero}</Link> : m.motivo || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </Dialogo>
  );
}
