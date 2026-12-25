import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  STATUS_BLOQUEADOS,
  STATUS_LABEL,
  TRANSICOES,
  formatarCodigos,
  formatarCpfCnpj,
  formatarMoeda,
  orientacaoFalta,
  textoFalta,
  totalLinha,
  type StatusOrcamento,
} from '@orcamentoks/shared';
import { useAuth } from '@/lib/auth';
import { useDuplicar, useExcluirOrcamento, useFaltas, useMudarStatus, useOrcamento } from '@/lib/consultas';
import { avisar } from '@/lib/avisos';
import { formatarData, formatarQtd } from '@/lib/utils';
import { cor, fonte, criarEstilos } from '@/lib/tema';
import { Botao, BotaoIcone, Carregando, Secao, SeloStatus, T, Vazio } from '@/components/ui';
import { BotaoCores, BotoesPdf } from '@/components/BotoesPdf';
import { Tela } from '@/components/Tela';

const acaoStatus: Record<StatusOrcamento, { rotulo: string; dica?: string }> = {
  RASCUNHO: { rotulo: 'Voltar para rascunho' },
  ENVIADO: { rotulo: 'Marcar como enviado' },
  APROVADO: { rotulo: 'Aprovar', dica: 'As peças do estoque serão reservadas.' },
  RECUSADO: { rotulo: 'Marcar como recusado' },
  CONCLUIDO: { rotulo: 'Concluir serviço', dica: 'As peças serão baixadas do estoque.' },
};

export default function OrcamentoDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { empresa } = useAuth();
  const q = useOrcamento(id);
  const mudarStatus = useMudarStatus();
  const duplicar = useDuplicar();
  const excluir = useExcluirOrcamento();
  const faltas = useFaltas(id);

  if (q.isLoading) return <Carregando />;
  if (!q.data || !empresa) return <View style={{ padding: 16 }}><Vazio titulo="Orçamento não encontrado" /></View>;
  const o = q.data;
  const bloqueado = STATUS_BLOQUEADOS.includes(o.status);

  const mudar = async (s: StatusOrcamento) => {
    const executar = () => mudarStatus.mutate({ id: o.id, status: s }, { onSuccess: () => avisar.ok(`Status alterado para ${STATUS_LABEL[s]}`) });
    // Aprovar e concluir mexem no estoque: se faltar peça, avisa antes. Quando a empresa não permite, a API recusa e explica.
    if (s === 'APROVADO' || s === 'CONCLUIDO') {
      const { data } = await faltas.refetch();
      if (data?.itens.length && (s === 'CONCLUIDO' || data.permitirSemEstoque)) {
        const verbo = s === 'CONCLUIDO' ? 'Concluir' : 'Aprovar';
        Alert.alert(`${verbo} sem estoque suficiente?`, `${data.itens.map(textoFalta).join('\n')}\n\nO estoque ficará negativo até a reposição.`, [
          { text: 'Cancelar', style: 'cancel' },
          { text: `${verbo} assim mesmo`, onPress: executar },
        ]);
        return;
      }
    }
    const dica = acaoStatus[s].dica;
    if (dica) Alert.alert(`${acaoStatus[s].rotulo}?`, dica, [{ text: 'Cancelar', style: 'cancel' }, { text: acaoStatus[s].rotulo, onPress: executar }]);
    else executar();
  };

  const confirmarExclusao = () =>
    Alert.alert(`Excluir o orçamento nº ${o.numero}?`, 'Esta ação não pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => excluir.mutate(o.id, { onSuccess: () => { avisar.ok('Orçamento excluído'); router.back(); } }),
      },
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          title: `Orçamento nº ${o.numero}`,
          headerRight: () => (!bloqueado ? <BotaoIcone icone="trash-2" rotulo="Excluir orçamento" corIcone={cor.branco} onPress={confirmarExclusao} /> : null),
        }}
      />
      <Tela
        atualizando={q.isRefetching}
        aoAtualizar={() => { q.refetch(); faltas.refetch(); }}
        rodape={<BotoesPdf tipo="orcamento" orcamento={o} />}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <SeloStatus status={o.status} />
          <Text style={e.datas}>
            {formatarData(o.data)}
            {o.validade ? `, válido até ${formatarData(o.validade)}` : ''}
          </Text>
        </View>

        {TRANSICOES[o.status].length > 0 && (
          <Secao titulo="Próximo passo">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TRANSICOES[o.status].map((s) => (
                <Botao
                  key={s}
                  pequeno
                  titulo={acaoStatus[s].rotulo}
                  variante={s === 'APROVADO' || s === 'CONCLUIDO' ? 'primario' : 'secundario'}
                  carregando={mudarStatus.isPending && mudarStatus.variables?.status === s}
                  disabled={mudarStatus.isPending}
                  onPress={() => void mudar(s)}
                />
              ))}
            </View>
            {o.status === 'APROVADO' && <T v="pequeno">As peças do estoque estão reservadas para este orçamento.</T>}
          </Secao>
        )}

        {!!faltas.data?.itens.length && (
          <View accessibilityRole="alert" style={e.falta}>
            <T style={{ fontFamily: fonte.semi }}>Peças acima do estoque</T>
            {faltas.data.itens.map((f) => <T key={f.itemEstoqueId}>• {textoFalta(f)}</T>)}
            <T v="pequeno">{orientacaoFalta(o.status, faltas.data.permitirSemEstoque)}</T>
          </View>
        )}

        <Secao titulo="Cliente">
          <View style={{ gap: 2 }}>
            <T style={{ fontFamily: fonte.media }}>{o.cliente.razaoSocial}</T>
            <T v="pequeno">{[formatarCpfCnpj(o.cliente.cpfCnpj), o.cliente.telefone, o.cliente.email].filter(Boolean).join('   ')}</T>
            {!!o.cliente.endereco && <T v="pequeno">{o.cliente.endereco}</T>}
          </View>
        </Secao>

        {!!o.codigoCliente && (
          <Secao titulo="Informações adicionais">
            <T>{o.codigoCliente}</T>
          </Secao>
        )}

        <Secao titulo="Serviços e peças">
          {o.itens.map((i, n) => (
            <View key={i.id} style={[e.item, n > 0 && { borderTopWidth: 1, borderTopColor: cor.linha, paddingTop: 12 }]}>
              <View style={e.itemTopo}>
                <View style={{ flex: 1 }}>
                  <RotuloLinha rotulo="Serviço" codigos={formatarCodigos(i)} />
                  <T>{i.descricao}</T>
                </View>
                <Text style={e.valor}>{formatarMoeda(i.valorTotal)}</Text>
              </View>
              {i.valorUnitario > 0 && (
                <T v="pequeno" style={fonte.numeros}>
                  Mão de obra: {formatarQtd(i.quantidade)} × {formatarMoeda(i.valorUnitario)} = {formatarMoeda(totalLinha(i))}
                </T>
              )}
              {i.pecas.map((p) => (
                <View key={p.id} style={e.peca}>
                  <View style={{ flex: 1 }}>
                    <RotuloLinha rotulo="Peça" codigos={formatarCodigos(p)} />
                    <T v="pequeno">{p.nome}</T>
                  </View>
                  <T v="pequeno" style={fonte.numeros}>
                    {formatarQtd(p.quantidade)} × {formatarMoeda(p.valorUnitario)}
                  </T>
                </View>
              ))}
            </View>
          ))}
          <View style={e.totais}>
            <View style={e.linhaTotal}><T v="pequeno">Subtotal</T><Text style={e.valorSuave}>{formatarMoeda(o.subtotal)}</Text></View>
            {o.desconto > 0 && (
              <View style={e.linhaTotal}>
                <T v="pequeno">Desconto{o.descontoTipo === 'PERCENTUAL' ? ` (${o.descontoValor}%)` : ''}</T>
                <Text style={e.valorSuave}>− {formatarMoeda(o.desconto)}</Text>
              </View>
            )}
            <View style={[e.linhaTotal, { borderTopWidth: 2, borderTopColor: cor.grafite, paddingTop: 8, marginTop: 4 }]}>
              <T style={{ fontFamily: fonte.semi }}>Total</T>
              <Text style={e.total}>{formatarMoeda(o.total)}</Text>
            </View>
          </View>
        </Secao>

        {(!!o.formaPagamento || !!o.observacoes) && (
          <Secao>
            {!!o.formaPagamento && (
              <View style={{ gap: 2 }}>
                <T v="rotulo">Forma de pagamento</T>
                <T>{o.formaPagamento}</T>
              </View>
            )}
            {!!o.observacoes && (
              <View style={{ gap: 2 }}>
                <T v="rotulo">Observações</T>
                <T>{o.observacoes}</T>
              </View>
            )}
          </Secao>
        )}

        <Botao titulo="Relatório técnico" icone="clipboard" variante="secundario" onPress={() => router.push({ pathname: '/orcamento/relatorio', params: { id: o.id } })} />
        <BotaoCores />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!bloqueado && <Botao titulo="Editar" icone="edit-2" variante="secundario" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/orcamento/editar', params: { id: o.id } })} />}
          <Botao
            titulo="Duplicar"
            icone="copy"
            variante="secundario"
            style={{ flex: 1 }}
            carregando={duplicar.isPending}
            onPress={() =>
              duplicar.mutate(o.id, {
                onSuccess: (novo) => {
                  avisar.ok(`Cópia criada: nº ${novo.numero}`);
                  router.replace({ pathname: '/orcamento/editar', params: { id: novo.id } });
                },
              })
            }
          />
        </View>
        {bloqueado && <T v="pequeno">Orçamentos aprovados ou concluídos não podem ser editados. Para alterar, volte o status para Enviado ou duplique.</T>}
        {!!o.criadoPor && <T v="pequeno">Criado por {o.criadoPor} em {formatarData(o.criadoEm)}.</T>}
      </Tela>
    </>
  );
}

/** Primeira linha de cada serviço ou peça: o que é e os códigos. A descrição vem embaixo. */
function RotuloLinha({ rotulo, codigos }: { rotulo: 'Serviço' | 'Peça'; codigos: string }) {
  return (
    <T v="pequeno">
      <Text style={{ fontFamily: fonte.semi, color: cor.texto }}>{rotulo}</Text>
      {codigos ? `  ${codigos}` : ''}
    </T>
  );
}

const e = criarEstilos(() =>
  StyleSheet.create({
  falta: { backgroundColor: 'rgba(245,200,66,.15)', borderWidth: 1, borderColor: cor.marca, borderRadius: 8, padding: 14, gap: 4 },
  datas: { fontFamily: fonte.regular, fontSize: 13, color: cor.suave, ...fonte.numeros },
  item: { gap: 6 },
  itemTopo: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  valor: { fontFamily: fonte.semi, fontSize: 15, color: cor.texto, ...fonte.numeros },
  peca: { flexDirection: 'row', gap: 10, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: cor.linha },
  totais: { borderTopWidth: 1, borderTopColor: cor.linha, paddingTop: 10, gap: 4 },
  linhaTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  valorSuave: { fontFamily: fonte.regular, fontSize: 14, color: cor.texto, ...fonte.numeros },
  total: { fontFamily: fonte.semi, fontSize: 22, color: cor.carbono, ...fonte.numeros },
  }),
);
