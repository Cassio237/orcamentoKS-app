import { Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { cor, criarEstilos } from '@/lib/tema';

/** Botão flutuante de criar (canto inferior direito). */
export function BotaoNovo({ rotulo, onPress }: { rotulo: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={onPress} style={({ pressed }) => [s.fab, pressed && { backgroundColor: cor.carbonoEscuro }]}>
      <Feather name="plus" size={26} color={cor.sobreCor} />
    </Pressable>
  );
}

const s = criarEstilos(() =>
  StyleSheet.create({
  fab: {
    position: 'absolute', right: 18, bottom: 18, width: 58, height: 58, borderRadius: 29, backgroundColor: cor.carbono,
    alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5,
  },
  }),
);
