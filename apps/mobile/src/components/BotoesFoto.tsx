import { View } from 'react-native';
import type { OrigemFoto } from '@/lib/fotos';
import { Botao } from './ui';

export function BotoesFoto({ aoEscolher, desativado }: { aoEscolher: (o: OrigemFoto) => void; desativado?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Botao titulo="Tirar foto" icone="camera" variante="secundario" pequeno disabled={desativado} onPress={() => aoEscolher('camera')} />
      <Botao titulo="Galeria" icone="image" variante="secundario" pequeno disabled={desativado} onPress={() => aoEscolher('galeria')} />
    </View>
  );
}
