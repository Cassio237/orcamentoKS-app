import { Text, View } from 'react-native';
import { formatarMoeda, type Servico } from '@orcamentoks/shared';
import { cor, fonte } from '@/lib/tema';
import { Linha } from './ui';

export function LinhaServico({ servico: s, onPress }: { servico: Servico; onPress: () => void }) {
  const codigos = [s.codigo, s.codigoExterno].filter(Boolean).join('   ');
  return (
    <Linha rotulo={`${s.nome}, ${formatarMoeda(s.precoBase)}`} onPress={onPress}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonte.media, fontSize: 16, color: cor.texto }} numberOfLines={2}>{s.nome}</Text>
        {!!codigos && <Text style={{ fontFamily: fonte.regular, fontSize: 13, color: cor.suave }}>{codigos}</Text>}
      </View>
      <Text style={{ fontFamily: fonte.semi, fontSize: 16, color: cor.texto, ...fonte.numeros }}>{formatarMoeda(s.precoBase)}</Text>
    </Linha>
  );
}
