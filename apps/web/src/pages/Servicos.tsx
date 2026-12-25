import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { formatarMoeda, servicoSchema, type Servico, type ServicoInput } from '@orcamentoks/shared';
import { useExcluirServico, useSalvarServico, useServicos } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { useDebounce } from '@/hooks/useDebounce';
import { ImportarPlanilha } from '@/components/ImportarPlanilha';
import { Botao } from '@/components/ui/botao';
import { Campo, Input } from '@/components/ui/campos';
import { Confirmar, Dialogo } from '@/components/ui/dialogo';
import { Busca, Cabecalho, Carregando, Paginacao, Tabela, Vazio } from '@/components/ui/diversos';

export function Servicos() {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const buscaD = useDebounce(busca);
  const q = useServicos({ busca: buscaD, pagina, porPagina: 25 });
  const excluir = useExcluirServico();
  const [editando, setEditando] = useState<Servico | 'novo' | null>(null);
  const [removendo, setRemovendo] = useState<Servico | null>(null);

  return (
    <>
      <Cabecalho titulo="Serviços" descricao="Cadastre os serviços que você faz para escolhê-los direto no orçamento.">
        <ImportarPlanilha tipo="servico" />
        <Botao onClick={() => setEditando('novo')}>
          <Plus className="size-4" aria-hidden /> Novo serviço
        </Botao>
      </Cabecalho>

      <Busca valor={busca} aoMudar={(v) => { setBusca(v); setPagina(1); }} placeholder="Buscar por nome ou código" className="mb-4 max-w-md" />

      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        busca ? (
          <Vazio titulo="Nenhum serviço encontrado" />
        ) : (
          <Vazio titulo="Nenhum serviço cadastrado ainda" acao={<Botao onClick={() => setEditando('novo')}>Cadastrar serviço</Botao>} />
        )
      ) : (
        <>
          <Tabela>
            <thead>
              <tr>
                <th>Serviço</th>
                <th>Código interno</th>
                <th>Código externo</th>
                <th className="text-right">Preço base</th>
                <th className="w-24"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {q.data.dados.map((s) => (
                <tr key={s.id}>
                  <td className="font-medium">{s.nome}</td>
                  <td className="text-suave">{s.codigo || '—'}</td>
                  <td className="text-suave">{s.codigoExterno || '—'}</td>
                  <td className="num text-right">{formatarMoeda(s.precoBase)}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setEditando(s)} aria-label={`Editar ${s.nome}`}><Pencil className="size-4" /></Botao>
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setRemovendo(s)} aria-label={`Excluir ${s.nome}`} className="hover:text-perigo"><Trash2 className="size-4" /></Botao>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
          <Paginacao pagina={pagina} total={q.data.total} porPagina={25} aoMudar={setPagina} />
        </>
      )}

      {editando && <FormServico servico={editando === 'novo' ? undefined : editando} aoFechar={() => setEditando(null)} />}

      <Confirmar
        aberto={!!removendo}
        aoMudar={(a) => !a && setRemovendo(null)}
        titulo={`Excluir ${removendo?.nome}?`}
        descricao="Orçamentos que usam este serviço mantêm a descrição e o valor."
        acao="Excluir serviço"
        carregando={excluir.isPending}
        aoConfirmar={() => excluir.mutate(removendo!.id, { onSuccess: () => { toast.success('Serviço excluído'); setRemovendo(null); } })}
      />
    </>
  );
}

function FormServico({ servico, aoFechar }: { servico?: Servico; aoFechar: () => void }) {
  const salvar = useSalvarServico();
  const f = useForm<ServicoInput>({
    resolver: zodResolver(servicoSchema),
    defaultValues: servico
      ? { nome: servico.nome, codigo: servico.codigo, codigoExterno: servico.codigoExterno, precoBase: servico.precoBase }
      : { nome: '', codigo: '', codigoExterno: '', precoBase: '' },
  });
  const e = f.formState.errors;
  const enviar = f.handleSubmit(async (dados) => {
    try {
      await salvar.mutateAsync({ id: servico?.id, dados });
      toast.success(servico ? 'Serviço atualizado' : 'Serviço cadastrado');
      aoFechar();
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });
  return (
    <Dialogo aberto aoMudar={(a) => !a && aoFechar()} titulo={servico ? 'Editar serviço' : 'Novo serviço'}>
      <form onSubmit={enviar} noValidate className="grid gap-4 sm:grid-cols-6">
        <Campo rotulo="Nome" erro={e.nome?.message} className="sm:col-span-6">
          {(p) => <Input {...p} autoFocus {...f.register('nome')} />}
        </Campo>
        <Campo rotulo="Código interno" erro={e.codigo?.message} dica={servico ? undefined : 'Vazio: gerado automaticamente'} className="sm:col-span-3">
          {(p) => <Input {...p} {...f.register('codigo')} />}
        </Campo>
        <Campo rotulo="Código externo" erro={e.codigoExterno?.message} className="sm:col-span-3">
          {(p) => <Input {...p} {...f.register('codigoExterno')} />}
        </Campo>
        <Campo rotulo="Preço base (R$)" erro={e.precoBase?.message} className="sm:col-span-3">
          {(p) => <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" className="num" {...f.register('precoBase')} />}
        </Campo>
        <div className="flex justify-end gap-2 sm:col-span-6">
          <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao type="submit" carregando={f.formState.isSubmitting}>{servico ? 'Salvar alterações' : 'Cadastrar serviço'}</Botao>
        </div>
      </form>
    </Dialogo>
  );
}
