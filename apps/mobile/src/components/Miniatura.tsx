import { View } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { urlArquivo } from '@/lib/api';
import { cor, raio } from '@/lib/tema';

/** Foto pequena de um produto nas listas. */
export function Miniatura({ foto, tamanho = 46 }: { foto: string | null; tamanho?: number }) {
  const base = { width: tamanho, height: tamanho, borderRadius: raio.sm, borderWidth: 1, borderColor: cor.linha };
  if (foto) return <Image source={{ uri: urlArquivo(foto) }} style={base} contentFit="cover" accessible={false} />;
  return (
    <View style={[base, { backgroundColor: cor.fundo, alignItems: 'center', justifyContent: 'center' }]} accessible={false}>
      <Feather name="package" size={18} color={cor.suave} />
    </View>
  );
}
