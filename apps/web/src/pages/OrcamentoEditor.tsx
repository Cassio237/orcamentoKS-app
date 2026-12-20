import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useFieldArray, useForm, useWatch, type Control, type Resolver, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Link2Off, ListChecks, PackageSearch, Plus, Trash2, UserRoundSearch } from 'lucide-react';
import type { z } from 'zod';
import {
  STATUS_BLOQUEADOS,
  calcularOrcamento,
  formatarCpfCnpj,
  formatarMoeda,
  formatarTelefone,
  orcamentoSchema,
  totalItem,
  totalLinha,
  type Orcamento,
} from '@orcamentoks/shared';
import { api, urlArquivo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useNovoOrcamentoPadrao, useOrcamento } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { cn, formatarData } from '@/lib/utils';
import { Botao } from '@/components/ui/botao';
import { Campo, Input, Textarea } from '@/components/ui/campos';
import { Carregando, SeloStatus, Vazio } from '@/components/ui/diversos';
import { Canhoto } from '@/components/orcamento/Canhoto';
import { SeletorCliente, SeletorEstoque, SeletorServico } from '@/components/orcamento/Seletores';

type Saida = z.output<typeof orcamentoSchema>;
type NumeroCampo = number | string;
interface PecaForm { nome: string; itemEstoqueId: string | null; valorUnitario: NumeroCampo; quantidade: NumeroCampo }
interface ItemForm { servicoId: string | null; tipo: string; descricao: string; valorUnitario: NumeroCampo; quantidade: NumeroCampo; pecas: PecaForm[] }
interface FormOrcamento {
  data: string;
  validade: string;
  clienteId: string | null;
  cliente: { cpfCnpj: string; razaoSocial: string; endereco: string; telefone: string; email: string };
  codigoCliente: string;
  salvarCliente: boolean;
  itens: ItemForm[];
  descontoValor: NumeroCampo;
  descontoTipo: 'PERCENTUAL' | 'VALOR';
  formaPagamento: string;
  observacoes: string;
}

const itemVazio = (): ItemForm => ({ servicoId: null, tipo: '', descricao: '', valorUnitario: '', quantidade: 1, pecas: [] });
const pecaVazia = (): PecaForm => ({ nome: '', itemEstoqueId: null, valorUnitario: '', quantidade: 1 });
const n = (v: NumeroCampo) => Number(String(v).replace(',', '.')) || 0;

const paraForm = (o: Orcamento): FormOrcamento => ({
  data: o.data,
  validade: o.validade ?? '',
  clienteId: o.clienteId,
  cliente: { ...o.cliente, cpfCnpj: formatarCpfCnpj(o.cliente.cpfCnpj) },
  codigoCliente: o.codigoCliente,
  salvarCliente: false,
  itens: o.itens.map((i) => ({
    servicoId: i.servicoId,
    tipo: i.tipo,
    descricao: i.descricao,
    valorUnitario: i.valorUnitario,
    quantidade: i.quantidade,
    pecas: i.pecas.map((p) => ({ nome: p.nome, itemEstoqueId: p.itemEstoqueId, valorUnitario: p.valorUnitario, quantidade: p.quantidade })),
  })),
  descontoValor: o.descontoValor,
  descontoTipo: o.descontoTipo,
  formaPagamento: o.formaPagamento,
  observacoes: o.observacoes,
});

export function OrcamentoEditor() {
  const { id } = useParams();
  const editando = !!id;
  const existente = useOrcamento(id);
  const padrao = useNovoOrcamentoPadrao(!editando);

  if (editando ? existente.isLoading : padrao.isLoading) return <Carregando />;
  if (editando && !existente.data) return <Vazio titulo="Orçamento não encontrado" acao={<Link to="/orcamentos" className="text-carbono underline">Voltar para a lista</Link>} />;

  if (existente.data && STATUS_BLOQUEADOS.includes(existente.data.status)) {
    return (
      <Vazio
        titulo={`O orçamento nº ${existente.data.numero} não pode ser editado`}
        texto="Orçamentos aprovados ou concluídos ficam travados, porque as peças já foram reservadas ou baixadas do estoque. Para alterar, volte o status para Enviado ou crie uma cópia."
        acao={<Link to={`/orcamentos/${id}`} className="font-medium text-carbono underline">Abrir orçamento</Link>}
      />
    );
  }

  const inicial: FormOrcamento = existente.data
    ? paraForm(existente.data)
    : {
        data: padrao.data?.data ?? new Date().toISOString().slice(0, 10),
        validade: padrao.data?.validade ?? '',
        clienteId: null,
        cliente: { cpfCnpj: '', razaoSocial: '', endereco: '', telefone: '', email: '' },
        codigoCliente: '',
        salvarCliente: true,
        itens: [itemVazio()],
        descontoValor: 0,
        descontoTipo: 'PERCENTUAL',
        formaPagamento: '',
        observacoes: padrao.data?.observacoes ?? '',
      };

  return (
    <FormularioOrcamento
      key={id ?? 'novo'}
      inicial={inicial}
      orcamento={existente.data}
      numeroPrevisto={existente.data ? String(existente.data.numero) : String(padrao.data?.numero ?? '—')}
    />
  );
}

function FormularioOrcamento({ inicial, orcamento, numeroPrevisto }: { inicial: FormOrcamento; orcamento?: Orcamento; numeroPrevisto: string }) {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const { empresa } = useAuth();
  const [seletorCliente, setSeletorCliente] = useState(false);
  const [imprimirDepois, setImprimirDepois] = useState(false);

  const f = useForm<FormOrcamento, unknown, Saida>({
    resolver: zodResolver(orcamentoSchema) as unknown as Resolver<FormOrcamento, unknown, Saida>,
    defaultValues: inicial,
    mode: 'onTouched',
  });
  const { register, control, formState, setValue } = f;
  const e = formState.errors;
  const itens = useFieldArray({ control, name: 'itens' });

  // Totais recalculados a cada digitação (mesma função que o servidor usa)
  const valores = useWatch({ control, name: ['itens', 'descontoValor', 'descontoTipo'] });
  const totais = useMemo(() => {
    const [its, dv, dt] = valores;
    const normal = (its ?? []).map((i) => ({
      valorUnitario: n(i.valorUnitario),
      quantidade: n(i.quantidade),
      pecas: (i.pecas ?? []).map((p) => ({ valorUnitario: n(p.valorUnitario), quantidade: n(p.quantidade) })),
    }));
    return calcularOrcamento(normal, n(dv), dt);
  }, [valores]);

  // Avisa antes de fechar a aba com alterações não salvas
  useEffect(() => {
    if (!formState.isDirty) return;
    const aviso = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [formState.isDirty]);

  const salvar = f.handleSubmit(
    async (dados) => {
      try {
        const salvo = orcamento ? await api.put<Orcamento>(`/orcamentos/${orcamento.id}`, dados) : await api.post<Orcamento>('/orcamentos', dados);
        qc.invalidateQueries({ queryKey: ['orcamentos'] });
        qc.invalidateQueries({ queryKey: ['clientes'] });
        toast.success(orcamento ? 'Orçamento atualizado' : `Orçamento nº ${salvo.numero} salvo`);
        f.reset(f.getValues());
        navegar(`/orcamentos/${salvo.id}${imprimirDepois ? '?imprimir=1' : ''}`);
      } catch (err) {
        aplicarErrosApi(err, f.setError);
      }
    },
    () => toast.error('Confira os campos destacados.'),
  );

  return (
    <form onSubmit={salvar} noValidate>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-suave">
            <Link to="/orcamentos" className="hover:text-texto">Orçamentos</Link>
            {orcamento && <> / <Link to={`/orcamentos/${orcamento.id}`} className="hover:text-texto">nº {orcamento.numero}</Link></>}
          </p>
          <h1 className="mt-1 flex items-center gap-3 text-[28px] leading-tight font-semibold tracking-[-0.01em] [font-stretch:92%]">
            {orcamento ? 'Editar orçamento' : 'Novo orçamento'}
            {orcamento && <SeloStatus status={orcamento.status} />}
          </h1>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="flex flex-col gap-5">
          {/* Datas */}
          <Secao titulo="Datas">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Campo rotulo="Data do orçamento" erro={e.data?.message}>
                {(p) => <Input {...p} type="date" {...register('data')} />}
              </Campo>
              <Campo rotulo="Válido até" erro={e.validade?.message}>
                {(p) => <Input {...p} type="date" {...register('validade')} />}
              </Campo>
            </div>
          </Secao>

          {/* Emitente: vem das configurações, não precisa digitar a cada orçamento */}
          <Secao
            titulo="Quem faz o orçamento"
            acao={<Link to="/configuracoes" className="text-sm font-medium text-carbono hover:underline">Alterar dados da empresa</Link>}
          >
            <div className="flex items-center gap-4">
              {empresa?.logo ? (
                <img src={urlArquivo(empresa.logo)} alt="" className="size-14 rounded border border-linha object-contain p-1" />
              ) : (
                <div className="grid size-14 place-items-center rounded border border-dashed border-linha text-[11px] text-suave">sem logo</div>
              )}
              <div className="min-w-0 text-[15px]">
                <p className="font-semibold">{empresa?.nome}</p>
                <p className="text-suave">
                  {[empresa?.endereco, empresa?.telefone, empresa?.email].filter(Boolean).join(', ') || 'Endereço, telefone e e-mail ainda não preenchidos.'}
                </p>
              </div>
            </div>
          </Secao>

          {/* Cliente */}
          <Secao
            titulo="Cliente"
            acao={
              <Botao variante="secundario" tamanho="sm" onClick={() => setSeletorCliente(true)}>
                <UserRoundSearch className="size-4" aria-hidden /> Carregar cliente
              </Botao>
            }
          >
            <div className="grid gap-4 sm:grid-cols-6">
              <Campo rotulo="CPF/CNPJ" erro={e.cliente?.cpfCnpj?.message} className="sm:col-span-2">
                {(p) => (
                  <Input
                    {...p}
                    inputMode="numeric"
                    {...register('cliente.cpfCnpj', {
                      onChange: (ev) => {
                        setValue('cliente.cpfCnpj', formatarCpfCnpj(ev.target.value));
                        setValue('clienteId', null);
                      },
                    })}
                  />
                )}
              </Campo>
              <Campo rotulo="Nome / Razão social" erro={e.cliente?.razaoSocial?.message} className="sm:col-span-4">
                {(p) => <Input {...p} {...register('cliente.razaoSocial')} />}
              </Campo>
              <Campo rotulo="Endereço" erro={e.cliente?.endereco?.message} className="sm:col-span-6">
                {(p) => <Input {...p} {...register('cliente.endereco')} />}
              </Campo>
              <Campo rotulo="Telefone" erro={e.cliente?.telefone?.message} className="sm:col-span-2">
                {(p) => (
                  <Input {...p} type="tel" {...register('cliente.telefone', { onChange: (ev) => setValue('cliente.telefone', formatarTelefone(ev.target.value)) })} />
                )}
              </Campo>
              <Campo rotulo="E-mail" erro={e.cliente?.email?.message} className="sm:col-span-2">
                {(p) => <Input {...p} type="email" {...register('cliente.email')} />}
              </Campo>
              <Campo rotulo="Código do cliente" erro={e.codigoCliente?.message} className="sm:col-span-2">
                {(p) => <Input {...p} {...register('codigoCliente')} />}
              </Campo>
            </div>
            <ClienteVinculo control={control} register={register} />
          </Secao>

          {/* Serviços */}
          <Secao titulo="Serviços">
            {e.itens?.root?.message || e.itens?.message ? <p className="mb-3 text-sm text-perigo">{e.itens?.root?.message ?? e.itens?.message}</p> : null}
            <ol className="flex flex-col gap-4">
              {itens.fields.map((campo, idx) => (
                <ItemServico key={campo.id} form={f} indice={idx} podeRemover={itens.fields.length > 1} aoRemover={() => itens.remove(idx)} />
              ))}
            </ol>
            <Botao variante="secundario" className="mt-4" onClick={() => itens.append(itemVazio())}>
              <Plus className="size-4" aria-hidden /> Adicionar serviço
            </Botao>
          </Secao>

          {/* Pagamento */}
          <Secao titulo="Pagamento">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Desconto" erro={e.descontoValor?.message}>
                {(p) => (
                  <div className="flex gap-2">
                    <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" className="num" {...register('descontoValor')} />
                    <AlternarDesconto control={control} aoMudar={(v) => setValue('descontoTipo', v, { shouldDirty: true })} />
                  </div>
                )}
              </Campo>
              <Campo rotulo="Forma de pagamento" erro={e.formaPagamento?.message}>
                {(p) => <Input {...p} placeholder="Ex.: 50% na aprovação e 50% na entrega, via PIX" {...register('formaPagamento')} />}
              </Campo>
            </div>
          </Secao>

          <Secao titulo="Observações">
            <Campo rotulo="Aparecem no rodapé do orçamento impresso" erro={e.observacoes?.message}>
              {(p) => <Textarea {...p} rows={4} {...register('observacoes')} />}
            </Campo>
          </Secao>
        </div>

        <Canhoto numero={numeroPrevisto} subtotal={totais.subtotal} desconto={totais.desconto} total={totais.total}>
          <Botao type="submit" carregando={formState.isSubmitting && !imprimirDepois} onClick={() => setImprimirDepois(false)} className="justify-center">
            Salvar
          </Botao>
          <Botao type="submit" variante="secundario" carregando={formState.isSubmitting && imprimirDepois} onClick={() => setImprimirDepois(true)} className="justify-center">
            Salvar e imprimir
          </Botao>
          {!orcamento && <p className="text-[13px] text-suave">O número é confirmado ao salvar.</p>}
          {orcamento && <p className="text-[13px] text-suave">Criado em {formatarData(orcamento.criadoEm)}{orcamento.criadoPor ? ` por ${orcamento.criadoPor}` : ''}.</p>}
        </Canhoto>
      </div>

      {/* No celular, o total e o botão de salvar ficam sempre à mão */}
      <div className="no-print fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-linha bg-white px-4 py-3 lg:hidden">
        <div>
          <p className="text-[13px] text-suave">Total</p>
          <p className="num text-xl leading-none font-semibold text-carbono">{formatarMoeda(totais.total)}</p>
        </div>
        <Botao type="submit" carregando={formState.isSubmitting && !imprimirDepois} onClick={() => setImprimirDepois(false)}>
          Salvar
        </Botao>
      </div>
      <div className="h-20 lg:hidden" aria-hidden />

      <SeletorCliente
        aberto={seletorCliente}
        aoMudar={setSeletorCliente}
        aoEscolher={(c) => {
          setValue('clienteId', c.id, { shouldDirty: true });
          setValue('cliente', { cpfCnpj: formatarCpfCnpj(c.cpfCnpj), razaoSocial: c.razaoSocial, endereco: c.endereco, telefone: c.telefone, email: c.email }, { shouldDirty: true, shouldValidate: true });
          setValue('salvarCliente', false);
        }}
      />
    </form>
  );
}

function Secao({ titulo, acao, children }: { titulo: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-linha bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

function ClienteVinculo({ control, register }: { control: Control<FormOrcamento, unknown, Saida>; register: UseFormReturn<FormOrcamento, unknown, Saida>["register"] }) {
  const clienteId = useWatch({ control, name: 'clienteId' });
  if (clienteId) return <p className="mt-3 text-[13px] text-suave">Vinculado a um cliente do cadastro. Alterações aqui valem só para este orçamento.</p>;
  return (
    <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-carbono" {...register('salvarCliente')} />
      Salvar este cliente no cadastro
    </label>
  );
}

function AlternarDesconto({ control, aoMudar }: { control: Control<FormOrcamento, unknown, Saida>; aoMudar: (v: 'PERCENTUAL' | 'VALOR') => void }) {
  const tipo = useWatch({ control, name: 'descontoTipo' });
  return (
    <div className="inline-flex shrink-0 rounded-md border border-linha p-0.5" role="radiogroup" aria-label="Tipo de desconto">
      {(['PERCENTUAL', 'VALOR'] as const).map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={tipo === t}
          onClick={() => aoMudar(t)}
          className={cn('h-8 rounded px-3 text-sm font-medium', tipo === t ? 'bg-grafite text-white' : 'text-suave hover:text-texto')}
        >
          {t === 'PERCENTUAL' ? '%' : 'R$'}
        </button>
      ))}
    </div>
  );
}

function ItemServico({ form, indice, podeRemover, aoRemover }: { form: UseFormReturn<FormOrcamento, unknown, Saida>; indice: number; podeRemover: boolean; aoRemover: () => void }) {
  const { register, control, formState, setValue } = form;
  const erros = formState.errors.itens?.[indice];
  const pecas = useFieldArray({ control, name: `itens.${indice}.pecas` });
  const [seletor, setSeletor] = useState<number | null>(null);
  const [seletorServico, setSeletorServico] = useState(false);
  const item = useWatch({ control, name: `itens.${indice}` });
  const totalServico = totalLinha({ valorUnitario: n(item?.valorUnitario ?? 0), quantidade: n(item?.quantidade ?? 0) });
  const total = totalItem({
    valorUnitario: n(item?.valorUnitario ?? 0),
    quantidade: n(item?.quantidade ?? 0),
    pecas: (item?.pecas ?? []).map((p) => ({ valorUnitario: n(p.valorUnitario), quantidade: n(p.quantidade) })),
  });

  return (
    <li className="rounded-md border border-linha">
      <div className="flex items-center justify-between gap-2 border-b border-linha bg-fundo/50 px-4 py-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-medium text-suave">Serviço {indice + 1}</span>
          <button type="button" onClick={() => setSeletorServico(true)} className="inline-flex items-center gap-1 rounded text-[13px] font-medium text-carbono hover:underline">
            <ListChecks className="size-3.5" aria-hidden /> Escolher do cadastro
          </button>
          {item?.servicoId && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-[12px] text-suave hover:underline"
              onClick={() => setValue(`itens.${indice}.servicoId`, null, { shouldDirty: true })}
              title="Desvincular do cadastro"
            >
              Vinculado ao cadastro <Link2Off className="size-3" aria-hidden />
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="num text-sm">
            <span className="text-suave">Total do serviço </span>
            <span className="font-semibold">{formatarMoeda(total)}</span>
          </span>
          {podeRemover && (
            <Botao variante="fantasma" tamanho="icone" onClick={aoRemover} aria-label={`Remover serviço ${indice + 1}`} className="size-8 hover:text-perigo">
              <Trash2 className="size-4" />
            </Botao>
          )}
        </div>
      </div>

      <div className="grid gap-3 p-4 sm:grid-cols-12">
        <Campo rotulo="Tipo" erro={erros?.tipo?.message} className="sm:col-span-4">
          {(p) => <Input {...p} placeholder="Ex.: Manutenção" {...register(`itens.${indice}.tipo`)} />}
        </Campo>
        <Campo rotulo="Descrição" erro={erros?.descricao?.message} className="sm:col-span-8">
          {(p) => <Textarea {...p} rows={2} className="min-h-10" {...register(`itens.${indice}.descricao`)} />}
        </Campo>
        <Campo rotulo="Valor unitário (R$)" erro={erros?.valorUnitario?.message} className="sm:col-span-4">
          {(p) => <Input {...p} type="number" min={0} step="0.01" inputMode="decimal" className="num" {...register(`itens.${indice}.valorUnitario`)} />}
        </Campo>
        <Campo rotulo="Quantidade" erro={erros?.quantidade?.message} className="sm:col-span-3">
          {(p) => <Input {...p} type="number" min={0} step="any" inputMode="decimal" className="num" {...register(`itens.${indice}.quantidade`)} />}
        </Campo>
        <div className="flex flex-col justify-end sm:col-span-5">
          <p className="num pb-2 text-right text-sm text-suave">Mão de obra: {formatarMoeda(totalServico)}</p>
        </div>
      </div>

      {/* Peças do serviço */}
      <div className="border-t border-linha px-4 pt-3 pb-4">
        {pecas.fields.length > 0 && (
          <div className="mb-3 hidden grid-cols-[minmax(0,1fr)_120px_96px_110px_36px] gap-2 text-[13px] font-medium text-suave sm:grid">
            <span>Peça</span>
            <span>Valor unit. (R$)</span>
            <span>Qtd.</span>
            <span className="text-right">Total</span>
            <span />
          </div>
        )}
        <ul className="flex flex-col gap-3 sm:gap-2">
          {pecas.fields.map((pc, j) => {
            const ep = erros?.pecas?.[j];
            const atual = item?.pecas?.[j];
            return (
              <li key={pc.id} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_120px_96px_110px_36px] sm:items-start">
                <div className="col-span-2 sm:col-span-1">
                  <div className="flex gap-1.5">
                    <Input aria-label="Nome da peça" aria-invalid={!!ep?.nome} placeholder="Nome da peça" {...register(`itens.${indice}.pecas.${j}.nome`)} />
                    <Botao variante="secundario" tamanho="icone" className="h-10 w-10" onClick={() => setSeletor(j)} aria-label="Escolher do estoque" title="Escolher do estoque">
                      <PackageSearch className="size-4" />
                    </Botao>
                  </div>
                  {atual?.itemEstoqueId && (
                    <button
                      type="button"
                      className="mt-1 inline-flex items-center gap-1 text-[12px] text-carbono hover:underline"
                      onClick={() => setValue(`itens.${indice}.pecas.${j}.itemEstoqueId`, null, { shouldDirty: true })}
                      title="Desvincular do estoque"
                    >
                      Do estoque (reserva ao aprovar) <Link2Off className="size-3" aria-hidden />
                    </button>
                  )}
                  {ep?.nome && <p className="mt-1 text-[13px] text-perigo">{ep.nome.message}</p>}
                </div>
                <Input aria-label="Valor unitário da peça" aria-invalid={!!ep?.valorUnitario} type="number" min={0} step="0.01" inputMode="decimal" className="num" {...register(`itens.${indice}.pecas.${j}.valorUnitario`)} />
                <Input aria-label="Quantidade da peça" aria-invalid={!!ep?.quantidade} type="number" min={0} step="any" inputMode="decimal" className="num" {...register(`itens.${indice}.pecas.${j}.quantidade`)} />
                <p className="num self-center text-right text-[15px]">{formatarMoeda(totalLinha({ valorUnitario: n(atual?.valorUnitario ?? 0), quantidade: n(atual?.quantidade ?? 0) }))}</p>
                <Botao variante="fantasma" tamanho="icone" onClick={() => pecas.remove(j)} aria-label={`Remover peça ${j + 1}`} className="justify-self-end hover:text-perigo">
                  <Trash2 className="size-4" />
                </Botao>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={() => pecas.append(pecaVazia())} className="mt-2 inline-flex items-center gap-1.5 rounded text-sm font-medium text-carbono hover:underline">
          <Plus className="size-4" aria-hidden /> Incluir peça
        </button>
      </div>

      <SeletorServico
        aberto={seletorServico}
        aoMudar={setSeletorServico}
        aoEscolher={(s) => {
          setValue(`itens.${indice}.servicoId`, s.id, { shouldDirty: true });
          setValue(`itens.${indice}.descricao`, s.nome, { shouldDirty: true, shouldValidate: true });
          setValue(`itens.${indice}.valorUnitario`, s.precoBase, { shouldDirty: true, shouldValidate: true });
        }}
      />
      <SeletorEstoque
        aberto={seletor !== null}
        aoMudar={(a) => !a && setSeletor(null)}
        aoEscolher={(est) => {
          if (seletor === null) return;
          const atual = form.getValues(`itens.${indice}.pecas.${seletor}`);
          pecas.update(seletor, {
            nome: est.nome,
            itemEstoqueId: est.id,
            valorUnitario: est.precoUnitario,
            quantidade: n(atual?.quantidade ?? 0) > 0 ? atual!.quantidade : 1,
          });
        }}
      />
    </li>
  );
}
