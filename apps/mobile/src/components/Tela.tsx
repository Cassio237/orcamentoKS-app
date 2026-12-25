import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cor } from '@/lib/tema';

/** Tela rolável que sobe quando o teclado abre. */
export function Tela({
  children,
  rodape,
  atualizando,
  aoAtualizar,
  style,
}: {
  children: ReactNode;
  /** Barra fixa no rodapé (ex.: total + Salvar) */
  rodape?: ReactNode;
  atualizando?: boolean;
  aoAtualizar?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: cor.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView
        contentContainerStyle={[{ padding: 16, gap: 14, paddingBottom: rodape ? 24 : bottom + 24 }, style]}
        keyboardShouldPersistTaps="handled"
        refreshControl={aoAtualizar ? <RefreshControl refreshing={!!atualizando} onRefresh={aoAtualizar} tintColor={cor.carbono} /> : undefined}
      >
        {children}
      </ScrollView>
      {rodape && (
        <View style={{ backgroundColor: cor.superficie, borderTopWidth: 1, borderTopColor: cor.linha, paddingHorizontal: 16, paddingTop: 12, paddingBottom: bottom + 12 }}>{rodape}</View>
      )}
    </KeyboardAvoidingView>
  );
}
