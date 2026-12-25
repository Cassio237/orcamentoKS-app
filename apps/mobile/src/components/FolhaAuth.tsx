import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cor, fonte } from '@/lib/tema';
import { T } from './ui';

/** Telas de entrada: uma "folha de talão" sobre o fundo grafite, igual ao site. */
export function FolhaAuth({ titulo, subtitulo, children, rodape }: { titulo: string; subtitulo: string; children: ReactNode; rodape?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: cor.barra }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 40, paddingBottom: bottom + 24, paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled">
        <T style={{ color: cor.branco, fontFamily: fonte.semi, fontSize: 17, marginBottom: 20 }}>OrçamentoKS</T>
        <View style={{ backgroundColor: cor.superficie, borderTopLeftRadius: 8, borderTopRightRadius: 8, padding: 22, gap: 16 }}>
          <View style={{ gap: 4 }}>
            <T v="titulo" style={{ fontSize: 24 }}>{titulo}</T>
            <T style={{ color: cor.suave }}>{subtitulo}</T>
          </View>
          {children}
        </View>
        <Picote />
        {rodape && <View style={{ marginTop: 20, alignItems: 'center' }}>{rodape}</View>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Borda picotada do talão */
export function Picote({ corFuro = cor.barra }: { corFuro?: string }) {
  return (
    <View style={{ height: 10, backgroundColor: cor.superficie, flexDirection: 'row', overflow: 'hidden', justifyContent: 'space-between', paddingHorizontal: 2 }} accessible={false}>
      {Array.from({ length: 40 }, (_, i) => (
        <View key={i} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: corFuro, marginTop: 5 }} />
      ))}
    </View>
  );
}
