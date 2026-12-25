import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { clienteSchema, formatarCpfCnpj, formatarTelefone, type Cliente, type ClienteInput } from '@orcamentoks/shared';
import { useClientes, useExcluirCliente, useSalvarCliente } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { useDebounce } from '@/hooks/useDebounce';
import { Botao } from '@/components/ui/botao';
import { Campo, Input } from '@/components/ui/campos';
import { Confirmar, Dialogo } from '@/components/ui/dialogo';
import { Busca, Cabecalho, Carregando, Paginacao, Tabela, Vazio } from '@/components/ui/diversos';

export function Clientes() {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const buscaD = useDebounce(busca);
  const q = useClientes({ busca: buscaD, pagina, porPagina: 20 });
  const excluir = useExcluirCliente();
  const [editando, setEditando] = useState<Cliente | 'novo' | null>(null);
  const [removendo, setRemovendo] = useState<Cliente | null>(null);

  return (
    <>
      <Cabecalho titulo="Clientes" descricao="Clientes salvos aqui podem ser carregados direto no orçamento.">
        <Botao onClick={() => setEditando('novo')}>
          <Plus className="size-4" aria-hidden /> Novo cliente
        </Botao>
      </Cabecalho>

      <Busca valor={busca} aoMudar={(v) => { setBusca(v); setPagina(1); }} placeholder="Buscar por nome ou CPF/CNPJ" className="mb-4 max-w-md" />

      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        busca ? (
          <Vazio titulo="Nenhum cliente encontrado" texto="Confira o nome ou o número digitado." />
        ) : (
          <Vazio
            titulo="Nenhum cliente cadastrado ainda"
            texto="Cadastre aqui ou marque “Salvar este cliente no cadastro” ao criar um orçamento."
            acao={<Botao onClick={() => setEditando('novo')}>Cadastrar cliente</Botao>}
          />
        )
      ) : (
        <>
          <Tabela>
            <thead>
              <tr>
                <th>Nome / Razão social</th>
                <th className="w-48">CPF/CNPJ</th>
                <th className="w-44">Telefone</th>
                <th className="w-24"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {q.data.dados.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="block font-medium">{c.razaoSocial}</span>
                    {c.endereco && <span className="text-pequeno text-suave">{c.endereco}</span>}
                  </td>
                  <td className="num">{formatarCpfCnpj(c.cpfCnpj)}</td>
                  <td className="num">{c.telefone || '—'}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setEditando(c)} aria-label={`Editar ${c.razaoSocial}`}>
                        <Pencil className="size-4" />
                      </Botao>
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setRemovendo(c)} aria-label={`Excluir ${c.razaoSocial}`} className="hover:text-perigo">
                        <Trash2 className="size-4" />
                      </Botao>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
          <Paginacao pagina={pagina} total={q.data.total} porPagina={20} aoMudar={setPagina} />
        </>
      )}

      {editando && <FormCliente cliente={editando === 'novo' ? undefined : editando} aoFechar={() => setEditando(null)} />}

      <Confirmar
        aberto={!!removendo}
        aoMudar={(a) => !a && setRemovendo(null)}
        titulo={`Excluir ${removendo?.razaoSocial}?`}
        descricao="Os orçamentos já feitos para este cliente continuam com os dados dele."
        acao="Excluir cliente"
        carregando={excluir.isPending}
        aoConfirmar={() => excluir.mutate(removendo!.id, { onSuccess: () => { toast.success('Cliente excluído'); setRemovendo(null); } })}
      />
    </>
  );
}

function FormCliente({ cliente, aoFechar }: { cliente?: Cliente; aoFechar: () => void }) {
  const salvar = useSalvarCliente();
  const f = useForm<ClienteInput>({
    resolver: zodResolver(clienteSchema),
    defaultValues: cliente
      ? { ...cliente, cpfCnpj: formatarCpfCnpj(cliente.cpfCnpj) }
      : { cpfCnpj: '', razaoSocial: '', endereco: '', telefone: '', email: '' },
  });
  const e = f.formState.errors;

  const enviar = f.handleSubmit(async (dados) => {
    try {
      await salvar.mutateAsync({ id: cliente?.id, dados });
      toast.success(cliente ? 'Cliente atualizado' : 'Cliente cadastrado');
      aoFechar();
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });

  return (
    <Dialogo aberto aoMudar={(a) => !a && aoFechar()} titulo={cliente ? 'Editar cliente' : 'Novo cliente'}>
      <form onSubmit={enviar} noValidate className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="CPF/CNPJ" erro={e.cpfCnpj?.message}>
          {(p) => <Input {...p} inputMode="numeric" autoFocus {...f.register('cpfCnpj', { onChange: (ev) => f.setValue('cpfCnpj', formatarCpfCnpj(ev.target.value)) })} />}
        </Campo>
        <Campo rotulo="Telefone" erro={e.telefone?.message}>
          {(p) => <Input {...p} type="tel" {...f.register('telefone', { onChange: (ev) => f.setValue('telefone', formatarTelefone(ev.target.value)) })} />}
        </Campo>
        <Campo rotulo="Nome / Razão social" erro={e.razaoSocial?.message} className="sm:col-span-2">
          {(p) => <Input {...p} {...f.register('razaoSocial')} />}
        </Campo>
        <Campo rotulo="Endereço" erro={e.endereco?.message} className="sm:col-span-2">
          {(p) => <Input {...p} {...f.register('endereco')} />}
        </Campo>
        <Campo rotulo="E-mail" erro={e.email?.message} className="sm:col-span-2">
          {(p) => <Input {...p} type="email" {...f.register('email')} />}
        </Campo>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao type="submit" carregando={f.formState.isSubmitting}>{cliente ? 'Salvar alterações' : 'Cadastrar cliente'}</Botao>
        </div>
      </form>
    </Dialogo>
  );
}
