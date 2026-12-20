import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { formatarMoeda, type ItemEstoque } from '@orcamentoks/shared';
import { api, urlArquivo } from '@/lib/api';
import { avisar } from '@/lib/avisos';
import { useAjustarEstoque, useExcluirItemEstoque, useMovimentacoes, type Movimentacao } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { formatarQtd, paraNumero } from '@/lib/utils';
import { cor, fonte } from '@/lib/tema';
import { Botao, BotaoIcone, Campo, Carregando, Secao, Segmentos, T, Vazio } from '@/components/ui';
import { Tela } from '@/components/Tela';

const rotuloMov: Record<Movimentacao['tipo'], string> = { AJUSTE: 'Ajuste', RESERVA: 'Reserva', LIBERACAO: 'Reserva liberada', BAIXA: 'Baixa' };

export default function DetalheEstoque() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['estoque', id], queryFn: () => api.get<ItemEstoque>(`/estoque/${id}`) });
  const movs = useMovimentacoes(id);
  const ajustar = useAjustarEstoque();
  const excluir = useExcluirItemEstoque();
  const [direcao, setDirecao] = useState<'entrada' | 'saida'>('entrada');
  const [qtd, setQtd] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erroQtd, setErroQtd] = useState<string>();

  if (q.isLoading) return <Carregando />;
  if (!q.data) return <View style={{ padding: 16 }}><Vazio titulo="Item não encontrado" /></View>;
  const i = q.data;

  const registrar = async () => {
    const n = Math.abs(paraNumero(qtd));
    if (!n) return setErroQtd('Informe a quantidade');
    setErroQtd(undefined);
    try {
      await ajustar.mutateAsync({ id: i.id, delta: direcao === 'entrada' ? n : -n, motivo });
      setQtd('');
      setMotivo('');
      movs.refetch();
      q.refetch();
      avisar.ok('Estoque ajustado');
    } catch (e) {
      aplicarErrosApi(e, () => {});
    }
  };

  const confirmarExclusao = () =>
    Alert.alert(`Excluir ${i.nome}?`, 'Orçamentos que usam esta peça mantêm o nome e o valor.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => excluir.mutate(i.id, { onSuccess: () => { avisar.ok('Item excluído'); router.back(); } }) },
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          title: i.nome,
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              <BotaoIcone icone="edit-2" rotulo="Editar item" corIcone={cor.branco} onPress={() => router.push({ pathname: '/estoque/editar', params: { id: i.id } })} />
              <BotaoIcone icone="trash-2" rotulo="Excluir item" corIcone={cor.branco} onPress={confirmarExclusao} />
            </View>
          ),
        }}
      />
      <Tela atualizando={q.isRefetching} aoAtualizar={() => { q.refetch(); movs.refetch(); }}>
        {!!i.foto && <Image source={{ uri: urlArquivo(i.foto) }} style={e.foto} contentFit="contain" accessibilityLabel={`Foto de ${i.nome}`} />}
        <Secao>
          <View style={e.numeros}>
            {[
              ['Em estoque', i.quantidadeEstoque],
              ['Reservado', i.quantidadeReservada],
              ['Disponível', i.quantidadeDisponivel],
            ].map(([rotulo, v], n) => (
              <View key={rotulo as string} style={{ flex: 1 }}>
                <T v="pequeno">{rotulo}</T>
                <Text style={[e.qtd, n === 2 && { color: (v as number) <= 0 ? cor.perigo : cor.carbono }]}>{formatarQtd(v as number)}</Text>
              </View>
            ))}
          </View>
          <T v="pequeno">
            {[i.codigo && `Código ${i.codigo}`, i.codigoExterno && `Cód. externo ${i.codigoExterno}`, `${formatarMoeda(i.precoUnitario)} por ${i.unidade}`].filter(Boolean).join('   ')}
          </T>
          {!!i.informacoes && <T>{i.informacoes}</T>}
        </Secao>

        <Secao titulo="Ajustar estoque">
          <Segmentos rotulo="Tipo de ajuste" valor={direcao} aoMudar={setDirecao} opcoes={[{ valor: 'entrada', rotulo: 'Entrada' }, { valor: 'saida', rotulo: 'Saída' }]} />
          <T v="pequeno">{direcao === 'entrada' ? 'Compra, devolução de fornecedor, contagem a mais.' : 'Perda, uso interno, contagem a menos.'}</T>
          <Campo rotulo={`Quantidade (${i.unidade})`} value={qtd} onChangeText={setQtd} keyboardType="decimal-pad" erro={erroQtd} />
          <Campo rotulo="Motivo (opcional)" value={motivo} onChangeText={setMotivo} placeholder="Ex.: NF 1234" />
          <Botao titulo={`Registrar ${direcao === 'entrada' ? 'entrada' : 'saída'}`} onPress={registrar} carregando={ajustar.isPending} />
        </Secao>

        <Secao titulo="Histórico">
          {movs.isLoading ? (
            <Carregando />
          ) : !movs.data?.length ? (
            <T v="pequeno">Nenhuma movimentação registrada.</T>
          ) : (
            movs.data.map((m) => (
              <View key={m.id} style={e.mov}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: fonte.media }}>{rotuloMov[m.tipo]}</T>
                  <T v="pequeno">
                    {new Date(m.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                    {m.orcamento ? `   Orçamento nº ${m.orcamento.numero}` : m.motivo ? `   ${m.motivo}` : ''}
                  </T>
                </View>
                <Text style={[e.movQtd, m.quantidade < 0 && { color: cor.perigo }]}>
                  {m.quantidade > 0 && m.tipo === 'AJUSTE' ? '+' : ''}
                  {formatarQtd(m.quantidade)}
                </Text>
              </View>
            ))
          )}
        </Secao>
      </Tela>
    </>
  );
}

const e = StyleSheet.create({
  foto: { height: 220, borderRadius: 8, borderWidth: 1, borderColor: cor.linha, backgroundColor: cor.branco },
  numeros: { flexDirection: 'row', gap: 8 },
  qtd: { fontFamily: fonte.semi, fontSize: 24, color: cor.texto, ...fonte.numeros },
  mov: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: cor.linha },
  movQtd: { fontFamily: fonte.semi, fontSize: 16, color: cor.texto, ...fonte.numeros },
});
