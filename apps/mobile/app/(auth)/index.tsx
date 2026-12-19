import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Pressable, Text } from 'react-native';
import { loginSchema, type LoginInput, type Sessao } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao, Campo } from '@/components/ui';
import { FolhaAuth } from '@/components/FolhaAuth';
import { cor, fonte } from '@/lib/tema';

export default function Entrar() {
  const { entrar } = useAuth();
  const config = useQuery({ queryKey: ['config'], queryFn: () => api.get<{ permitirCadastro: boolean }>('/auth/config') });
  const f = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', senha: '' } });

  const enviar = f.handleSubmit(async (dados) => {
    try {
      await entrar(await api.post<Sessao>('/auth/login', dados));
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  return (
    <FolhaAuth
      titulo="Entrar"
      subtitulo="Acesse os orçamentos da sua empresa."
      rodape={
        config.data?.permitirCadastro !== false && (
          <Pressable onPress={() => router.push('/cadastro')} accessibilityRole="link">
            <Text style={{ color: 'rgba(255,255,255,.75)', fontFamily: fonte.regular, fontSize: 15 }}>
              Ainda não usa? <Text style={{ color: cor.branco, fontFamily: fonte.semi, textDecorationLine: 'underline' }}>Cadastre sua empresa</Text>
            </Text>
          </Pressable>
        )
      }
    >
      <Controller
        control={f.control}
        name="email"
        render={({ field, fieldState }) => (
          <Campo rotulo="E-mail" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} erro={fieldState.error?.message} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
        )}
      />
      <Controller
        control={f.control}
        name="senha"
        render={({ field, fieldState }) => (
          <Campo rotulo="Senha" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} erro={fieldState.error?.message} secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void enviar()} />
        )}
      />
      <Link href="/esqueci-senha" style={{ color: cor.carbono, fontFamily: fonte.media, fontSize: 14, marginTop: -6 }}>
        Esqueci minha senha
      </Link>
      <Botao titulo="Entrar" onPress={enviar} carregando={f.formState.isSubmitting} />
    </FolhaAuth>
  );
}
