import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { Controller, useFieldArray, useForm, useWatch, type Control, type UseFormReturn } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { Feather } from '@expo/vector-icons';
import { Alert } from 'react-native';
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
import { api } from '@/lib/api';
import { avisar } from '@/lib/avisos';
import { useAuth } from '@/lib/auth';
import { useNovoOrcamentoPadrao, useOrcamento, useProdutoDaPeca } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { selecao } from '@/lib/selecao';
import { formatarQtd, hojeIso, numeroParaCampo, paraNumero } from '@/lib/utils';
import { cor, fonte, criarEstilos } from '@/lib/tema';
import { Botao, BotaoIcone, Caixa, Campo, Carregando, Secao, Segmentos, T, Vazio } from '@/components/ui';
import { CampoData } from '@/components/CampoData';
import { Tela } from '@/components/Tela';

interface PecaForm { nome: string; itemEstoqueId: string | null; codigo: string; codigoExterno: string; valorUnitario: string; quantidade: string }
interface ItemForm { servicoId: string | null; codigo: string; codigoExterno: string; descricao: string; valorUnitario: string; quantidade: string; pecas: PecaForm[] }
interface Form {
  data: string;
  validade: string;
  clienteId: string | null;
  cliente: { cpfCnpj: string; razaoSocial: string; endereco: string; telefone: string; email: string };
  codigoCliente: string;
  salvarCliente: boolean;
  itens: ItemForm[];
  descontoValor: string;
  descontoTipo: 'PERCENTUAL' | 'VALOR';
  formaPagamento: string;
  observacoes: string;
}

const itemVazio = (): ItemForm => ({ servicoId: null, codigo: '', codigoExterno: '', descricao: '', valorUnitario: '', quantidade: '1', pecas: [] });
const pecaVazia = (): PecaForm => ({ nome: '', itemEstoqueId: null, codigo: '', codigoExterno: '', valorUnitario: '', quantidade: '1' });

const paraForm = (o: Orcamento): Form => ({
  data: o.data,
  validade: o.validade ?? '',
  clienteId: o.clienteId,
  cliente: { ...o.cliente, cpfCnpj: formatarCpfCnpj(o.cliente.cpfCnpj) },
  codigoCliente: o.codigoCliente,
  salvarCliente: false,
  itens: o.itens.map((i) => ({
    servicoId: i.servicoId,
    codigo: i.codigo,
    codigoExterno: i.codigoExterno,
    descricao: i.descricao,
    valorUnitario: numeroParaCampo(i.valorUnitario),
    quantidade: numeroParaCampo(i.quantidade),
    pecas: i.pecas.map((p) => ({ nome: p.nome, itemEstoqueId: p.itemEstoqueId, codigo: p.codigo, codigoExterno: p.codigoExterno, valorUnitario: numeroParaCampo(p.valorUnitario), quantidade: numeroParaCampo(p.quantidade) })),
  })),
  descontoValor: numeroParaCampo(o.descontoValor),
  descontoTipo: o.descontoTipo,
  formaPagamento: o.formaPagamento,
  observacoes: o.observacoes,
});

/** Converte os campos de texto (com vírgula) para o formato que a API espera. */
const paraEnvio = (f: Form) => ({
  ...f,
  itens: f.itens.map((i) => ({
    ...i,
    valorUnitario: paraNumero(i.valorUnitario),
    quantidade: paraNumero(i.quantidade),
    pecas: i.pecas.map((p) => ({ ...p, valorUnitario: paraNumero(p.valorUnitario), quantidade: paraNumero(p.quantidade) })),
  })),
  descontoValor: paraNumero(f.descontoValor),
});

export default function EditorOrcamento() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existente = useOrcamento(id);
  const padrao = useNovoOrcamentoPadrao(!id);

  if (id ? existente.isLoading : padrao.isLoading) return <Carregando />;
  if (id && !existente.data) return <View style={{ padding: 16 }}><Vazio titulo="Orçamento não encontrado" /></View>;
  if (existente.data && STATUS_BLOQUEADOS.includes(existente.data.status)) {
    return (
      <View style={{ padding: 16 }}>
        <Vazio titulo="Este orçamento não pode ser editado" texto="Orçamentos aprovados ou concluídos ficam travados. Volte o status para Enviado ou duplique." />
      </View>
    );
  }

  const inicial: Form = existente.data
    ? paraForm(existente.data)
    : {
        data: padrao.data?.data ?? hojeIso(),
        validade: padrao.data?.validade ?? '',
        clienteId: null,
        cliente: { cpfCnpj: '', razaoSocial: '', endereco: '', telefone: '', email: '' },
        codigoCliente: '',
        salvarCliente: true,
        itens: [itemVazio()],
        descontoValor: '',
        descontoTipo: 'PERCENTUAL',
        formaPagamento: '',
        observacoes: padrao.data?.observacoes ?? '',
      };

  return <Formulario key={id ?? 'novo'} inicial={inicial} orcamento={existente.data} numero={existente.data?.numero ?? padrao.data?.numero} />;
}

function Formulario({ inicial, orcamento, numero }: { inicial: Form; orcamento?: Orcamento; numero?: number }) {
  const qc = useQueryClient();
  const f = useForm<Form>({ defaultValues: inicial });
  const { control, setValue, formState } = f;
  const e = formState.errors;
  const itens = useFieldArray({ control, name: 'itens' });
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const navigation = useNavigation();

  // Pergunta antes de sair com alterações não salvas
  usePreventRemove(formState.isDirty && !salvo, ({ data }) => {
    Alert.alert('Descartar alterações?', 'Você tem alterações que ainda não foram salvas.', [
      { text: 'Continuar editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const valores = useWatch({ control, name: ['itens', 'descontoValor', 'descontoTipo'] });
  const totais = useMemo(() => {
    const [its, dv, dt] = valores;
    return calcularOrcamento(paraEnvio({ ...inicial, itens: its ?? [], descontoValor: dv, descontoTipo: dt }).itens, paraNumero(dv), dt);
  }, [valores, inicial]);

  const salvar = f.handleSubmit(async (dados) => {
    f.clearErrors();
    const envio = paraEnvio(dados);
    // Mesma validação do servidor, com mensagens nos campos certos
    const r = orcamentoSchema.safeParse(envio);
    if (!r.success) {
      for (const issue of r.error.issues) f.setError(issue.path.join('.') as never, { message: issue.message });
      avisar.erro('Confira os campos destacados.');
      return;
    }
    setSalvando(true);
    try {
      const res = orcamento ? await api.put<Orcamento>(`/orcamentos/${orcamento.id}`, envio) : await api.post<Orcamento>('/orcamentos', envio);
      qc.invalidateQueries({ queryKey: ['orcamentos'] });
      qc.invalidateQueries({ queryKey: ['clientes'] });
      setSalvo(true);
      avisar.ok(orcamento ? 'Orçamento atualizado' : `Orçamento nº ${res.numero} salvo`);
      setTimeout(() => (orcamento ? router.back() : router.replace(`/orcamento/${res.id}`)), 0);
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    } finally {
      setSalvando(false);
    }
  });

  const carregarCliente = () => {
    selecao.aoEscolherCliente((c) => {
      setValue('clienteId', c.id, { shouldDirty: true });
      setValue('cliente', { cpfCnpj: formatarCpfCnpj(c.cpfCnpj), razaoSocial: c.razaoSocial, endereco: c.endereco, telefone: c.telefone, email: c.email }, { shouldDirty: true });
      setValue('salvarCliente', false);
      f.clearErrors('cliente');
    });
    router.push('/selecionar-cliente');
  };

  const texto = (name: Parameters<typeof f.register>[0], rotulo: string, extra: object = {}) => (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Campo rotulo={rotulo} value={String(field.value ?? '')} onChangeText={field.onChange} onBlur={field.onBlur} erro={fieldState.error?.message} {...extra} />
      )}
    />
  );

  return (
    <>
      <Stack.Screen options={{ title: orcamento ? `Editar nº ${orcamento.numero}` : 'Novo orçamento' }} />
      <Tela
        rodape={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T v="pequeno">{totais.desconto > 0 ? `Desconto de ${formatarMoeda(totais.desconto)}` : numero ? `Orçamento nº ${numero}` : 'Total'}</T>
              <Text style={e2.total} accessibilityLiveRegion="polite">{formatarMoeda(totais.total)}</Text>
            </View>
            <Botao titulo="Salvar" onPress={salvar} carregando={salvando} style={{ minWidth: 120 }} />
          </View>
        }
      >
        <Secao titulo="Datas">
          <Controller control={control} name="data" render={({ field }) => <CampoData rotulo="Data do orçamento" valor={field.value} aoMudar={field.onChange} erro={e.data?.message} />} />
          <Controller control={control} name="validade" render={({ field }) => <CampoData rotulo="Válido até" valor={field.value} aoMudar={field.onChange} erro={e.validade?.message} opcional />} />
        </Secao>

        <Secao titulo="Cliente" acao={<Botao titulo="Carregar" icone="user" pequeno variante="secundario" onPress={carregarCliente} />}>
          <Controller
            control={control}
            name="cliente.cpfCnpj"
            render={({ field, fieldState }) => (
              <Campo
                rotulo="CPF/CNPJ"
                value={field.value}
                onChangeText={(v) => {
                  field.onChange(formatarCpfCnpj(v));
                  setValue('clienteId', null);
                }}
                erro={fieldState.error?.message}
                keyboardType="number-pad"
              />
            )}
          />
          {texto('cliente.razaoSocial', 'Nome / Razão social')}
          {texto('cliente.endereco', 'Endereço')}
          <Controller
            control={control}
            name="cliente.telefone"
            render={({ field, fieldState }) => <Campo rotulo="Telefone" value={field.value} onChangeText={(v) => field.onChange(formatarTelefone(v))} erro={fieldState.error?.message} keyboardType="phone-pad" />}
          />
          {texto('cliente.email', 'E-mail', { keyboardType: 'email-address', autoCapitalize: 'none' })}
          <VinculoCliente control={control} />
        </Secao>

        <Secao titulo="Informações adicionais">
          {texto('codigoCliente', 'Pedidos, requisições de compra e outras referências', {
            multiline: true,
            scrollEnabled: false,
            placeholder: 'Ex.: Número Pedido \nRequisição',
            dica: 'Uma por linha. Aparece no orçamento logo abaixo do cliente.',
          })}
        </Secao>

        <Secao titulo="Serviços">
          {!!(e.itens?.root?.message || e.itens?.message) && <T style={{ color: cor.perigo }}>{e.itens?.root?.message ?? e.itens?.message}</T>}
          {itens.fields.map((campo, idx) => (
            <ItemServico key={campo.id} form={f} indice={idx} podeRemover={itens.fields.length > 1} aoRemover={() => itens.remove(idx)} />
          ))}
          <Botao titulo="Adicionar serviço" icone="plus" variante="secundario" onPress={() => itens.append(itemVazio())} />
        </Secao>

        <Secao titulo="Pagamento">
          <View style={{ gap: 5 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1, minWidth: 0 }}>{texto('descontoValor', 'Desconto', { keyboardType: 'decimal-pad', placeholder: '0' })}</View>
              <Controller control={control} name="descontoTipo" render={({ field }) => (
                <Segmentos rotulo="Tipo de desconto" valor={field.value} aoMudar={(v) => field.onChange(v)} opcoes={[{ valor: 'PERCENTUAL', rotulo: '%' }, { valor: 'VALOR', rotulo: 'R$' }]} />
              )} />
            </View>
          </View>
          {texto('formaPagamento', 'Forma de pagamento', { placeholder: 'Ex.: 50% na aprovação, 50% na entrega' })}
          {texto('observacoes', 'Observações', { multiline: true })}
        </Secao>
      </Tela>
    </>
  );
}

function VinculoCliente({ control }: { control: Control<Form> }) {
  const clienteId = useWatch({ control, name: 'clienteId' });
  if (clienteId) return <T v="pequeno">Vinculado a um cliente do cadastro.</T>;
  return <Controller control={control} name="salvarCliente" render={({ field }) => <Caixa marcado={field.value} aoMudar={field.onChange} rotulo="Salvar no cadastro de clientes" />} />;
}

/** Mostra a que produto do estoque a peça está ligada e avisa se o orçamento usa mais do que o disponível. */
function SituacaoEstoque({ control, codigo, itemEstoqueId, aoDesvincular }: { control: Control<Form>; codigo: string; itemEstoqueId: string | null; aoDesvincular: () => void }) {
  const { empresa } = useAuth();
  const itens = useWatch({ control, name: 'itens' });
  const produto = useProdutoDaPeca(codigo, itemEstoqueId);
  if (!produto) return null;
  // A mesma peça pode aparecer em mais de um serviço: vale a soma
  const usadas = (itens ?? [])
    .flatMap((i) => i.pecas ?? [])
    .filter((p) => p.itemEstoqueId === produto.id || p.codigo.trim() === produto.codigo)
    .reduce((soma, p) => soma + paraNumero(p.quantidade), 0);
  return (
    <View style={{ gap: 6 }}>
      <Pressable onPress={aoDesvincular} accessibilityRole="button" accessibilityLabel="Desvincular do estoque" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Feather name="link" size={12} color={cor.carbono} />
        <Text style={{ flexShrink: 1, color: cor.carbono, fontFamily: fonte.regular, fontSize: 12.5 }}>
          Do estoque: {produto.nome} ({formatarQtd(produto.quantidadeDisponivel)} {produto.unidade} disponível). Toque para desvincular.
        </Text>
      </Pressable>
      {usadas > produto.quantidadeDisponivel && (
        <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 6 }}>
          <Feather name="alert-triangle" size={14} color={cor.perigo} style={{ marginTop: 2 }} />
          <Text style={{ flexShrink: 1, color: cor.perigo, fontFamily: fonte.media, fontSize: 13.5 }}>
            Este orçamento usa {formatarQtd(usadas)} {produto.unidade}, acima do disponível.{empresa?.permitirSemEstoque === false ? ' Não será possível aprovar.' : ''}
          </Text>
        </View>
      )}
    </View>
  );
}

function ItemServico({ form, indice, podeRemover, aoRemover }: { form: UseFormReturn<Form>; indice: number; podeRemover: boolean; aoRemover: () => void }) {
  const { control, formState } = form;
  const erros = formState.errors.itens?.[indice];
  const pecas = useFieldArray({ control, name: `itens.${indice}.pecas` });
  const item = useWatch({ control, name: `itens.${indice}` });
  const total = item
    ? totalItem({
        valorUnitario: paraNumero(item.valorUnitario),
        quantidade: paraNumero(item.quantidade),
        pecas: (item.pecas ?? []).map((p) => ({ valorUnitario: paraNumero(p.valorUnitario), quantidade: paraNumero(p.quantidade) })),
      })
    : 0;

  const escolherDoEstoque = (j: number) => {
    selecao.aoEscolherEstoque((est) => {
      const atual = form.getValues(`itens.${indice}.pecas.${j}`);
      pecas.update(j, {
        nome: est.nome,
        itemEstoqueId: est.id,
        codigo: est.codigo,
        codigoExterno: est.codigoExterno,
        valorUnitario: numeroParaCampo(est.precoUnitario),
        quantidade: paraNumero(atual?.quantidade) > 0 ? atual!.quantidade : '1',
      });
    });
    router.push('/selecionar-estoque');
  };

  const escolherServico = () => {
    selecao.aoEscolherServico((s) => {
      form.setValue(`itens.${indice}.servicoId`, s.id, { shouldDirty: true });
      form.setValue(`itens.${indice}.codigo`, s.codigo, { shouldDirty: true });
      form.setValue(`itens.${indice}.codigoExterno`, s.codigoExterno, { shouldDirty: true });
      form.setValue(`itens.${indice}.descricao`, s.nome, { shouldDirty: true });
      form.setValue(`itens.${indice}.valorUnitario`, numeroParaCampo(s.precoBase), { shouldDirty: true });
      form.clearErrors(`itens.${indice}`);
    });
    router.push('/selecionar-servico');
  };

  /** Desvincular limpa os códigos que vieram do cadastro (o código interno é o que liga a peça ao estoque). */
  const limparCodigos = (campo: `itens.${number}` | `itens.${number}.pecas.${number}`) => {
    form.setValue(`${campo}.codigo`, '', { shouldDirty: true });
    form.setValue(`${campo}.codigoExterno`, '', { shouldDirty: true });
  };
  const camposCodigo = (base: `itens.${number}` | `itens.${number}.pecas.${number}`, erro?: { codigo?: { message?: string }; codigoExterno?: { message?: string } }) => (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {([['codigo', 'Código interno'], ['codigoExterno', 'Código externo']] as const).map(([nome, rotulo]) => (
        <Controller
          key={nome}
          control={control}
          name={`${base}.${nome}`}
          render={({ field }) => <Campo rotulo={rotulo} value={field.value} onChangeText={field.onChange} maxLength={60} autoCapitalize="characters" autoCorrect={false} erro={erro?.[nome]?.message} containerStyle={{ flex: 1 }} />}
        />
      ))}
    </View>
  );

  const campoNum = (name: `itens.${number}.valorUnitario` | `itens.${number}.quantidade` | `itens.${number}.pecas.${number}.valorUnitario` | `itens.${number}.pecas.${number}.quantidade`, rotulo: string, erro?: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <Campo rotulo={rotulo} value={field.value} onChangeText={field.onChange} keyboardType="decimal-pad" erro={erro} style={fonte.numeros} containerStyle={{ flex: 1 }} />}
    />
  );

  return (
    <View style={e2.item}>
      <View style={e2.itemTopo}>
        <T v="rotulo">Serviço {indice + 1}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={e2.itemTotal}>{formatarMoeda(total)}</Text>
          {podeRemover && <BotaoIcone icone="trash-2" rotulo={`Remover serviço ${indice + 1}`} onPress={aoRemover} />}
        </View>
      </View>
      <View style={{ padding: 12, gap: 12 }}>
        <Botao titulo="Escolher do cadastro" icone="list" variante="secundario" pequeno style={{ alignSelf: 'flex-start' }} onPress={escolherServico} />
        {!!item?.servicoId && (
          <Pressable onPress={() => { form.setValue(`itens.${indice}.servicoId`, null, { shouldDirty: true }); limparCodigos(`itens.${indice}`); }} accessibilityRole="button" accessibilityLabel="Desvincular do cadastro de serviços" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Feather name="link" size={12} color={cor.carbono} />
            <Text style={{ color: cor.carbono, fontFamily: fonte.regular, fontSize: 12.5 }}>Do cadastro de serviços. Toque para desvincular.</Text>
          </Pressable>
        )}
        {camposCodigo(`itens.${indice}`, erros)}
        <Controller control={control} name={`itens.${indice}.descricao`} render={({ field }) => <Campo rotulo="Descrição" value={field.value} onChangeText={field.onChange} multiline erro={erros?.descricao?.message} />} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {campoNum(`itens.${indice}.valorUnitario`, 'Valor (R$)', erros?.valorUnitario?.message)}
          {campoNum(`itens.${indice}.quantidade`, 'Quantidade', erros?.quantidade?.message)}
        </View>
      </View>

      <View style={e2.pecas}>
        {pecas.fields.map((pc, j) => {
          const ep = erros?.pecas?.[j];
          const atual = item?.pecas?.[j];
          return (
            <View key={pc.id} style={e2.peca}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <T v="rotulo">Peça {j + 1}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={e2.pecaTotal}>{formatarMoeda(totalLinha({ valorUnitario: paraNumero(atual?.valorUnitario), quantidade: paraNumero(atual?.quantidade) }))}</Text>
                  <BotaoIcone icone="x" rotulo={`Remover peça ${j + 1}`} onPress={() => pecas.remove(j)} />
                </View>
              </View>
              {camposCodigo(`itens.${indice}.pecas.${j}`, ep)}
              <Controller
                control={control}
                name={`itens.${indice}.pecas.${j}.nome`}
                render={({ field }) => (
                  <Campo
                    rotulo="Nome"
                    value={field.value}
                    onChangeText={field.onChange}
                    erro={ep?.nome?.message}
                    direita={<Botao titulo="Estoque" icone="package" pequeno variante="secundario" style={{ minHeight: 46 }} onPress={() => escolherDoEstoque(j)} />}
                  />
                )}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {campoNum(`itens.${indice}.pecas.${j}.valorUnitario`, 'Valor (R$)', ep?.valorUnitario?.message)}
                {campoNum(`itens.${indice}.pecas.${j}.quantidade`, 'Qtd.', ep?.quantidade?.message)}
              </View>
              <SituacaoEstoque
                control={control}
                codigo={atual?.codigo ?? ''}
                itemEstoqueId={atual?.itemEstoqueId ?? null}
                aoDesvincular={() => { form.setValue(`itens.${indice}.pecas.${j}.itemEstoqueId`, null, { shouldDirty: true }); limparCodigos(`itens.${indice}.pecas.${j}`); }}
              />
            </View>
          );
        })}
        <Botao titulo="Incluir peça" icone="plus" variante="fantasma" pequeno onPress={() => pecas.append(pecaVazia())} style={{ alignSelf: 'flex-start' }} />
      </View>
    </View>
  );
}

const e2 = criarEstilos(() =>
  StyleSheet.create({
  total: { fontFamily: fonte.semi, fontSize: 24, color: cor.carbono, ...fonte.numeros },
  item: { borderWidth: 1, borderColor: cor.linha, borderRadius: 6, overflow: 'hidden' },
  itemTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: cor.fundo, paddingLeft: 12, paddingRight: 4, minHeight: 44, borderBottomWidth: 1, borderBottomColor: cor.linha },
  itemTotal: { fontFamily: fonte.semi, fontSize: 15, color: cor.texto, ...fonte.numeros, marginRight: 4 },
  pecas: { borderTopWidth: 1, borderTopColor: cor.linha, padding: 12, gap: 12 },
  peca: { gap: 10, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: cor.linha },
  pecaTotal: { fontFamily: fonte.media, fontSize: 14, color: cor.texto, ...fonte.numeros },
  }),
);
