import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Feather } from '@expo/vector-icons';
import { formatarData } from '@/lib/utils';
import { esquemaAtual, cor } from '@/lib/tema';
import { Campo, estilos } from './ui';

const paraIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const paraDate = (iso: string) => (iso ? new Date(`${iso}T12:00:00`) : new Date());

/** Campo de data com o seletor nativo de cada sistema. Valor no formato AAAA-MM-DD. */
export function CampoData({ rotulo, valor, aoMudar, erro, opcional }: { rotulo: string; valor: string; aoMudar: (iso: string) => void; erro?: string; opcional?: boolean }) {
  const [aberto, setAberto] = useState(false);

  if (Platform.OS === 'web') {
    return <Campo rotulo={rotulo} value={valor} onChangeText={aoMudar} placeholder="AAAA-MM-DD" erro={erro} />;
  }

  const abrir = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: paraDate(valor), mode: 'date', onChange: (e, d) => e.type === 'set' && d && aoMudar(paraIso(d)) });
    } else setAberto((v) => !v);
  };

  return (
    <View style={{ gap: 5 }}>
      <Text style={estilos.rotulo}>{rotulo}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${rotulo}: ${valor ? formatarData(valor) : 'não definida'}`} onPress={abrir} style={[estilos.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, !!erro && estilos.inputErro]}>
          <Text style={[estilos.corpo, !valor && { color: cor.suave }]}>{valor ? formatarData(valor) : 'Sem data'}</Text>
          <Feather name="calendar" size={17} color={cor.suave} />
        </Pressable>
        {opcional && !!valor && (
          <Pressable accessibilityLabel={`Limpar ${rotulo}`} onPress={() => aoMudar('')} hitSlop={8}>
            <Feather name="x" size={18} color={cor.suave} />
          </Pressable>
        )}
      </View>
      {aberto && Platform.OS === 'ios' && (
        <DateTimePicker value={paraDate(valor)} mode="date" display="inline" locale="pt-BR" onChange={(_, d) => d && aoMudar(paraIso(d))} accentColor={cor.carbono} themeVariant={esquemaAtual() === 'escuro' ? 'dark' : 'light'} />
      )}
      {!!erro && <Text style={[estilos.dica, { color: cor.perigo }]}>{erro}</Text>}
    </View>
  );
}
