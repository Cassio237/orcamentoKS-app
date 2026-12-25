import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ImagePlus, Loader2, Moon, Pencil, Plus, Sun, Trash2 } from 'lucide-react';
import type { z } from 'zod';
import {
  empresaSchema,
  formatarCpfCnpj,
  formatarTelefone,
  trocarSenhaSchema,
  usuarioAtualizarSchema,
  usuarioCriarSchema,
  type Empresa,
  type SessaoAtiva,
  type EmpresaInput,
  type Usuario,
} from '@orcamentoks/shared';
import { ApiError, api, mensagemErro, urlArquivo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useTema, type Tema } from '@/lib/tema';
import { cn } from '@/lib/utils';
import { useEmpresa, useUsuarios } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao } from '@/components/ui/botao';
import { Campo, Input, Select, Textarea } from '@/components/ui/campos';
import { Confirmar, Dialogo } from '@/components/ui/dialogo';
import { Cabecalho, Carregando, Tabela } from '@/components/ui/diversos';

export function Configuracoes() {
  const { usuario } = useAuth();
  const [params] = useSearchParams();
  const empresa = useEmpresa();
  const admin = usuario?.papel === 'ADMIN';

  return (
    <>
      <Cabecalho titulo="Configurações" />
      {params.get('boasVindas') && (
        <div className="mb-6 rounded-lg border border-carbono/30 bg-carbono-claro px-5 py-4">
          <p className="font-semibold">Sua empresa foi criada.</p>
          <p className="text-corpo text-suave">Preencha os dados abaixo e adicione a logo: eles aparecem no cabeçalho de todo orçamento impresso.</p>
        </div>
      )}
      <div className="flex flex-col gap-6">
        {empresa.isLoading || !empresa.data ? <Carregando /> : <FormEmpresa empresa={empresa.data} podeEditar={admin} />}
        {admin && <Equipe />}
        <Aparencia />
        <TrocarSenha />
        <Dispositivos />
      </div>
    </>
  );
}

function Painel({ titulo, descricao, acao, children }: { titulo: string; descricao?: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-linha bg-superficie p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-destaque font-semibold">{titulo}</h2>
          {descricao && <p className="mt-0.5 text-sm text-suave">{descricao}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

/** Reduz a imagem para no máximo 600px e converte para PNG (arquivo leve, aceito pela API). */
async function prepararLogo(arquivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, 600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('falha'))), 'image/png'));
}

function Logo({ empresa, podeEditar }: { empresa: Empresa; podeEditar: boolean }) {
  const { atualizarEmpresa } = useAuth();
  const qc = useQueryClient();
  const arquivo = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);

  const aplicar = (e: Empresa) => {
    atualizarEmpresa(e);
    qc.setQueryData(['empresa'], e);
  };

  const enviar = async (a: File) => {
    setEnviando(true);
    try {
      aplicar(await api.enviarArquivo<Empresa>('/empresa/logo', await prepararLogo(a), 'logo.png'));
      toast.success('Logo atualizada');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Não foi possível ler essa imagem. Use PNG, JPG ou WEBP.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div>
      <p className="mb-1 text-pequeno font-medium text-suave">Logo</p>
      <button
        type="button"
        disabled={!podeEditar || enviando}
        onClick={() => arquivo.current?.click()}
        className="grid aspect-square w-full place-items-center overflow-hidden rounded-md border border-dashed border-linha bg-fundo/40 text-suave hover:border-carbono hover:text-carbono disabled:cursor-default disabled:hover:border-linha"
        aria-label={empresa.logo ? 'Trocar logo' : 'Adicionar logo'}
      >
        {enviando ? (
          <Loader2 className="size-6 animate-spin" aria-hidden />
        ) : empresa.logo ? (
          <img src={urlArquivo(empresa.logo)} alt="Logo da empresa" className="max-h-full max-w-full object-contain p-2" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-sm">
            <ImagePlus className="size-6" aria-hidden /> Adicionar logo
          </span>
        )}
      </button>
      {empresa.logo && podeEditar && (
        <button
          type="button"
          className="mt-1 text-pequeno text-suave hover:text-perigo"
          onClick={async () => {
            try {
              aplicar(await api.delete('/empresa/logo').then(() => api.get<Empresa>('/empresa')));
            } catch (err) {
              toast.error(mensagemErro(err));
            }
          }}
        >
          Remover logo
        </button>
      )}
      <input
        ref={arquivo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(ev) => {
          const a = ev.target.files?.[0];
          ev.target.value = '';
          if (a) void enviar(a);
        }}
      />
    </div>
  );
}

function FormEmpresa({ empresa, podeEditar }: { empresa: Empresa; podeEditar: boolean }) {
  const { atualizarEmpresa } = useAuth();
  const qc = useQueryClient();
  const f = useForm<EmpresaInput>({
    resolver: zodResolver(empresaSchema),
    defaultValues: { ...empresa, cpfCnpj: formatarCpfCnpj(empresa.cpfCnpj) },
  });
  const e = f.formState.errors;

  const enviar = f.handleSubmit(async (dados) => {
    try {
      const salvo = await api.put<Empresa>('/empresa', dados);
      atualizarEmpresa(salvo);
      qc.setQueryData(['empresa'], salvo);
      f.reset({ ...salvo, cpfCnpj: formatarCpfCnpj(salvo.cpfCnpj) });
      toast.success('Dados da empresa salvos');
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });

  return (
    <Painel titulo="Dados da empresa" descricao={podeEditar ? 'Aparecem no cabeçalho dos orçamentos.' : 'Só administradores podem alterar estes dados.'}>
      <div className="grid gap-5 md:grid-cols-[160px_1fr]">
        <Logo empresa={empresa} podeEditar={podeEditar} />
        <form onSubmit={enviar} noValidate>
          <fieldset disabled={!podeEditar} className="grid gap-4 sm:grid-cols-6">
            <Campo rotulo="Nome da empresa" erro={e.nome?.message} className="sm:col-span-4">
              {(p) => <Input {...p} {...f.register('nome')} />}
            </Campo>
            <Campo rotulo="CPF/CNPJ" erro={e.cpfCnpj?.message} className="sm:col-span-2">
              {(p) => <Input {...p} inputMode="numeric" {...f.register('cpfCnpj', { onChange: (ev) => f.setValue('cpfCnpj', formatarCpfCnpj(ev.target.value)) })} />}
            </Campo>
            <Campo rotulo="Endereço" erro={e.endereco?.message} className="sm:col-span-6">
              {(p) => <Input {...p} {...f.register('endereco')} />}
            </Campo>
            <Campo rotulo="Telefone" erro={e.telefone?.message} className="sm:col-span-2">
              {(p) => <Input {...p} type="tel" {...f.register('telefone', { onChange: (ev) => f.setValue('telefone', formatarTelefone(ev.target.value)) })} />}
            </Campo>
            <Campo rotulo="E-mail" erro={e.email?.message} className="sm:col-span-2">
              {(p) => <Input {...p} type="email" {...f.register('email')} />}
            </Campo>
            <Campo rotulo="Responsável" erro={e.responsavel?.message} className="sm:col-span-2">
              {(p) => <Input {...p} {...f.register('responsavel')} />}
            </Campo>
            <Campo rotulo="Validade padrão (dias)" erro={e.validadePadraoDias?.message} className="sm:col-span-2">
              {(p) => <Input {...p} type="number" min={1} max={365} className="num" {...f.register('validadePadraoDias')} />}
            </Campo>
            <Campo rotulo="Observações padrão" dica="Já vêm preenchidas em todo orçamento novo." erro={e.observacoesPadrao?.message} className="sm:col-span-6">
              {(p) => <Textarea {...p} rows={3} {...f.register('observacoesPadrao')} />}
            </Campo>
            <div className="border-t border-linha pt-4 sm:col-span-6">
              <p className="mb-2 font-semibold">Estoque</p>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-1 size-4 shrink-0 accent-carbono" {...f.register('permitirSemEstoque')} />
                <span>
                  <span className="block text-corpo">Permitir aprovar orçamentos sem peças suficientes no estoque</span>
                  <span className="block text-pequeno text-suave">O sistema avisa a falta, e a quantidade pode ficar negativa até a reposição. Desmarcado, a aprovação é bloqueada.</span>
                </span>
              </label>
            </div>
          </fieldset>
          {podeEditar && (
            <div className="mt-5 flex justify-end">
              <Botao type="submit" carregando={f.formState.isSubmitting} disabled={!f.formState.isDirty}>Salvar dados da empresa</Botao>
            </div>
          )}
        </form>
      </div>
    </Painel>
  );
}

/** Nome amigável a partir do "user agent" do navegador ou do nome enviado pelo app. */
function nomeDispositivo(ua: string) {
  if (!ua) return 'Dispositivo desconhecido';
  if (!/Mozilla|AppleWebKit/.test(ua)) return ua; // apps mandam um nome legível
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return so ? `${nav} no ${so}` : nav;
}

function Dispositivos() {
  const { sair } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['sessoes'], queryFn: () => api.get<SessaoAtiva[]>('/auth/sessoes') });
  const [confirmarTodos, setConfirmarTodos] = useState(false);

  const desconectar = async (s: SessaoAtiva) => {
    try {
      await api.delete(`/auth/sessoes/${s.id}`);
      if (s.atual) return void (await sair());
      qc.invalidateQueries({ queryKey: ['sessoes'] });
      toast.success('Dispositivo desconectado');
    } catch (err) {
      toast.error(mensagemErro(err));
    }
  };

  return (
    <Painel
      titulo="Dispositivos conectados"
      descricao="Onde sua conta está aberta, no site e no app. Desconecte o que você não reconhecer."
      acao={<Botao variante="secundario" tamanho="sm" onClick={() => setConfirmarTodos(true)}>Sair de todos</Botao>}
    >
      {q.isLoading ? <Carregando /> : (
        <ul className="divide-y divide-linha rounded-md border border-linha">
          {q.data?.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">
                  {nomeDispositivo(s.dispositivo)}
                  {s.atual && <span className="ml-2 text-pequeno font-normal text-ok">este dispositivo</span>}
                </p>
                <p className="text-pequeno text-suave">
                  Entrou em {new Date(s.criadoEm).toLocaleDateString('pt-BR')}. Último acesso {new Date(s.ultimoUsoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.
                </p>
              </div>
              <Botao variante="fantasma" tamanho="sm" onClick={() => desconectar(s)} className="hover:text-perigo">
                {s.atual ? 'Sair' : 'Desconectar'}
              </Botao>
            </li>
          ))}
        </ul>
      )}
      <Confirmar
        aberto={confirmarTodos}
        aoMudar={setConfirmarTodos}
        titulo="Sair de todos os dispositivos?"
        descricao="Você e qualquer outra pessoa usando sua conta precisarão entrar de novo, inclusive neste navegador e no app."
        acao="Sair de todos"
        aoConfirmar={async () => {
          await api.post('/auth/sair-de-todos').catch(() => {});
          await sair();
        }}
      />
    </Painel>
  );
}

function Equipe() {
  const { usuario: eu } = useAuth();
  const q = useUsuarios(true);
  const qc = useQueryClient();
  const [editando, setEditando] = useState<Usuario | 'novo' | null>(null);
  const [removendo, setRemovendo] = useState<Usuario | null>(null);
  const [removendoCarregando, setRemovendoCarregando] = useState(false);

  return (
    <Painel
      titulo="Equipe"
      descricao="Quem pode acessar os orçamentos desta empresa."
      acao={<Botao variante="secundario" tamanho="sm" onClick={() => setEditando('novo')}><Plus className="size-4" aria-hidden /> Adicionar pessoa</Botao>}
    >
      {q.isLoading ? <Carregando /> : (
        <Tabela>
          <thead><tr><th>Nome</th><th>E-mail</th><th className="w-36">Acesso</th><th className="w-24"><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>
            {q.data?.map((u) => (
              <tr key={u.id}>
                <td className="font-medium">{u.nome}{u.id === eu?.id && <span className="ml-2 text-pequeno font-normal text-suave">(você)</span>}</td>
                <td>{u.email}</td>
                <td>{u.papel === 'ADMIN' ? 'Administrador' : 'Membro'}</td>
                <td>
                  <div className="flex justify-end gap-1">
                    <Botao variante="fantasma" tamanho="icone" onClick={() => setEditando(u)} aria-label={`Editar ${u.nome}`}><Pencil className="size-4" /></Botao>
                    {u.id !== eu?.id && (
                      <Botao variante="fantasma" tamanho="icone" onClick={() => setRemovendo(u)} aria-label={`Remover ${u.nome}`} className="hover:text-perigo"><Trash2 className="size-4" /></Botao>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
      {editando && <FormUsuario usuario={editando === 'novo' ? undefined : editando} aoFechar={() => setEditando(null)} />}
      <Confirmar
        aberto={!!removendo}
        aoMudar={(a) => !a && setRemovendo(null)}
        titulo={`Remover ${removendo?.nome}?`}
        descricao="A pessoa perde o acesso na hora. Os orçamentos que ela criou continuam salvos."
        acao="Remover acesso"
        carregando={removendoCarregando}
        aoConfirmar={async () => {
          setRemovendoCarregando(true);
          try {
            await api.delete(`/usuarios/${removendo!.id}`);
            qc.invalidateQueries({ queryKey: ['usuarios'] });
            toast.success('Acesso removido');
            setRemovendo(null);
          } catch (err) {
            aplicarErrosApi(err, () => {});
          } finally {
            setRemovendoCarregando(false);
          }
        }}
      />
    </Painel>
  );
}

type UsuarioForm = { nome: string; email: string; senha: string; papel: 'ADMIN' | 'MEMBRO' };

function FormUsuario({ usuario, aoFechar }: { usuario?: Usuario; aoFechar: () => void }) {
  const qc = useQueryClient();
  const f = useForm<UsuarioForm>({
    resolver: zodResolver((usuario ? usuarioAtualizarSchema : usuarioCriarSchema) as typeof usuarioCriarSchema),
    defaultValues: { nome: usuario?.nome ?? '', email: usuario?.email ?? '', senha: '', papel: usuario?.papel ?? 'MEMBRO' },
  });
  const e = f.formState.errors;
  const enviar = f.handleSubmit(async (d) => {
    try {
      if (usuario) await api.put(`/usuarios/${usuario.id}`, { nome: d.nome, papel: d.papel, senha: d.senha });
      else await api.post('/usuarios', d);
      qc.invalidateQueries({ queryKey: ['usuarios'] });
      toast.success(usuario ? 'Pessoa atualizada' : 'Pessoa adicionada');
      aoFechar();
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });
  return (
    <Dialogo aberto aoMudar={(a) => !a && aoFechar()} titulo={usuario ? `Editar ${usuario.nome}` : 'Adicionar pessoa à equipe'} descricao={usuario ? undefined : 'Combine a senha inicial com a pessoa. Ela pode trocar depois em Configurações.'}>
      <form onSubmit={enviar} noValidate className="grid gap-4">
        <Campo rotulo="Nome" erro={e.nome?.message}>{(p) => <Input {...p} autoFocus {...f.register('nome')} />}</Campo>
        {!usuario && <Campo rotulo="E-mail" erro={e.email?.message}>{(p) => <Input {...p} type="email" {...f.register('email')} />}</Campo>}
        <Campo rotulo={usuario ? 'Nova senha (deixe em branco para manter)' : 'Senha inicial'} erro={e.senha?.message}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...f.register('senha')} />}
        </Campo>
        <Campo rotulo="Acesso" erro={e.papel?.message} dica="Administradores alteram os dados da empresa e gerenciam a equipe.">
          {(p) => <Select {...p} {...f.register('papel')}><option value="MEMBRO">Membro</option><option value="ADMIN">Administrador</option></Select>}
        </Campo>
        <div className="flex justify-end gap-2">
          <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao type="submit" carregando={f.formState.isSubmitting}>{usuario ? 'Salvar alterações' : 'Adicionar pessoa'}</Botao>
        </div>
      </form>
    </Dialogo>
  );
}

function Aparencia() {
  const { tema, definir } = useTema();
  const opcoes: { valor: Tema; rotulo: string; Icone: typeof Sun }[] = [
    { valor: 'claro', rotulo: 'Claro', Icone: Sun },
    { valor: 'escuro', rotulo: 'Escuro', Icone: Moon },
  ];
  return (
    <Painel titulo="Aparência" descricao="Vale só para este navegador.">
      <div className="inline-flex gap-1 rounded-lg border border-linha p-1" role="radiogroup" aria-label="Tema">
        {opcoes.map(({ valor, rotulo, Icone }) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={tema === valor}
            onClick={() => definir(valor)}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-md px-4 font-medium transition-colors',
              tema === valor ? 'bg-grafite text-white' : 'text-suave hover:bg-fundo hover:text-texto',
            )}
          >
            <Icone className="size-[18px]" aria-hidden />
            {rotulo}
          </button>
        ))}
      </div>
    </Painel>
  );
}

function TrocarSenha() {
  const f = useForm<z.input<typeof trocarSenhaSchema>>({ resolver: zodResolver(trocarSenhaSchema), defaultValues: { senhaAtual: '', novaSenha: '' } });
  const e = f.formState.errors;
  const enviar = f.handleSubmit(async (d) => {
    try {
      await api.post('/auth/me/senha', d);
      f.reset();
      toast.success('Senha alterada. Os outros dispositivos foram desconectados.');
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });
  return (
    <Painel titulo="Minha senha">
      <form onSubmit={enviar} noValidate className="grid max-w-xl gap-4 sm:grid-cols-2">
        <Campo rotulo="Senha atual" erro={e.senhaAtual?.message}>{(p) => <Input {...p} type="password" autoComplete="current-password" {...f.register('senhaAtual')} />}</Campo>
        <Campo rotulo="Nova senha" erro={e.novaSenha?.message}>{(p) => <Input {...p} type="password" autoComplete="new-password" {...f.register('novaSenha')} />}</Campo>
        <div className="sm:col-span-2"><Botao type="submit" variante="secundario" carregando={f.formState.isSubmitting}>Alterar senha</Botao></div>
      </form>
    </Painel>
  );
}
