import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { cadastroSchema, type CadastroInput, type Sessao } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao, Campo } from '@/components/ui';
import { FolhaAuth } from '@/components/FolhaAuth';
import { cor, fonte } from '@/lib/tema';

export default function Cadastro() {
  const { entrar } = useAuth();
  const f = useForm<CadastroInput>({ resolver: zodResolver(cadastroSchema), defaultValues: { empresaNome: '', nome: '', email: '', senha: '' } });

  const enviar = f.handleSubmit(async (dados) => {
    try {
      await entrar(await api.post<Sessao>('/auth/cadastro', dados));
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  const campo = (name: keyof CadastroInput, rotulo: string, extra: object = {}) => (
    <Controller
      control={f.control}
      name={name}
      render={({ field, fieldState }) => <Campo rotulo={rotulo} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} erro={fieldState.error?.message} {...extra} />}
    />
  );

  return (
    <FolhaAuth
      titulo="Cadastrar empresa"
      subtitulo="Você será o administrador e poderá convidar sua equipe depois."
      rodape={
        <Pressable onPress={() => router.back()} accessibilityRole="link">
          <Text style={{ color: 'rgba(255,255,255,.75)', fontFamily: fonte.regular, fontSize: 15 }}>
            Já tem conta? <Text style={{ color: cor.branco, fontFamily: fonte.semi, textDecorationLine: 'underline' }}>Entrar</Text>
          </Text>
        </Pressable>
      }
    >
      {campo('empresaNome', 'Nome da empresa', { autoComplete: 'organization' })}
      {campo('nome', 'Seu nome', { autoComplete: 'name', textContentType: 'name' })}
      {campo('email', 'E-mail', { keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email' })}
      {campo('senha', 'Senha', { secureTextEntry: true, autoComplete: 'new-password', textContentType: 'newPassword', dica: 'Pelo menos 8 caracteres.' })}
      <Botao titulo="Criar conta" onPress={enviar} carregando={f.formState.isSubmitting} />
    </FolhaAuth>
  );
}
