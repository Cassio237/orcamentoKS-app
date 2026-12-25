import { Text, View } from 'react-native';
import { formatarCodigos, formatarMoeda, type ItemEstoque } from '@orcamentoks/shared';
import { formatarQtd } from '@/lib/utils';
import { cor, fonte } from '@/lib/tema';
import { Miniatura } from './Miniatura';
import { Linha } from './ui';

export function LinhaEstoque({ item: i, onPress }: { item: ItemEstoque; onPress: () => void }) {
  const falta = i.quantidadeDisponivel <= 0;
  return (
    <Linha rotulo={`${i.nome}, ${formatarQtd(i.quantidadeDisponivel)} disponível`} onPress={onPress}>
      <Miniatura foto={i.foto} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonte.media, fontSize: 16, color: cor.texto }} numberOfLines={1}>{i.nome}</Text>
        <Text style={{ fontFamily: fonte.regular, fontSize: 13, color: cor.suave }}>
          {[formatarCodigos(i), formatarMoeda(i.precoUnitario)].filter(Boolean).join('   ')}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: fonte.semi, fontSize: 16, color: falta ? cor.perigo : cor.texto, ...fonte.numeros }}>
          {formatarQtd(i.quantidadeDisponivel)} {i.unidade}
        </Text>
        <Text style={{ fontFamily: fonte.regular, fontSize: 12, color: cor.suave }}>{i.quantidadeReservada > 0 ? `${formatarQtd(i.quantidadeReservada)} reservado` : 'disponível'}</Text>
      </View>
    </Linha>
  );
}
