import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Feather } from '@expo/vector-icons';
import { empresaSchema, formatarCpfCnpj, formatarTelefone, type Empresa } from '@orcamentoks/shared';
import { api, mensagemErro, urlArquivo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { avisar } from '@/lib/avisos';
import { aplicarErrosApi } from '@/lib/formulario';
import { cor } from '@/lib/tema';
import { Botao, Caixa, Campo, Secao, T } from '@/components/ui';
import { Tela } from '@/components/Tela';

interface Form { nome: string; cpfCnpj: string; endereco: string; telefone: string; email: string; responsavel: string; validadePadraoDias: string; observacoesPadrao: string; permitirSemEstoque: boolean }

export default function DadosEmpresa() {
  const { empresa, usuario, atualizarEmpresa } = useAuth();
  const qc = useQueryClient();
  const admin = usuario?.papel === 'ADMIN';
  const [enviandoLogo, setEnviandoLogo] = useState(false);
  const f = useForm<Form>({
    defaultValues: { ...empresa!, cpfCnpj: formatarCpfCnpj(empresa!.cpfCnpj), validadePadraoDias: String(empresa!.validadePadraoDias) },
  });

  const aplicar = (e: Empresa) => {
    atualizarEmpresa(e);
    qc.setQueryData(['empresa'], e);
  };

  const escolherLogo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: true });
    if (r.canceled || !r.assets[0]) return;
    setEnviandoLogo(true);
    try {
      // Reduz para no máximo 600px e converte para PNG antes de enviar
      const a = r.assets[0];
      const ctx = ImageManipulator.manipulate(a.uri);
      if (Math.max(a.width, a.height) > 600) ctx.resize(a.width >= a.height ? { width: 600 } : { height: 600 });
      const img = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.PNG });
      aplicar(await api.enviarArquivo<Empresa>('/empresa/logo', { uri: img.uri, nome: 'logo.png', tipo: 'image/png' }));
      avisar.ok('Logo atualizada');
    } catch (e) {
      avisar.erro(mensagemErro(e));
    } finally {
      setEnviandoLogo(false);
    }
  };

  const enviar = f.handleSubmit(async (d) => {
    const dados = { ...d, validadePadraoDias: Number(d.validadePadraoDias) };
    const r = empresaSchema.safeParse(dados);
    if (!r.success) {
      for (const issue of r.error.issues) f.setError(issue.path.join('.') as keyof Form, { message: issue.message });
      return;
    }
    try {
      const salvo = await api.put<Empresa>('/empresa', dados);
      aplicar(salvo);
      f.reset({ ...salvo, cpfCnpj: formatarCpfCnpj(salvo.cpfCnpj), validadePadraoDias: String(salvo.validadePadraoDias) });
      avisar.ok('Dados da empresa salvos');
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  const campo = (name: Exclude<keyof Form, 'permitirSemEstoque'>, rotulo: string, extra: object = {}) => (
    <Controller control={f.control} name={name} render={({ field, fieldState }) => <Campo rotulo={rotulo} value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} editable={admin} {...extra} />} />
  );

  return (
    <Tela rodape={admin ? <Botao titulo="Salvar dados da empresa" onPress={enviar} carregando={f.formState.isSubmitting} disabled={!f.formState.isDirty} /> : undefined}>
      {!admin && <T v="pequeno">Só administradores podem alterar estes dados.</T>}
      <Secao titulo="Logo">
        <Pressable
          onPress={admin ? escolherLogo : undefined}
          disabled={!admin || enviandoLogo}
          accessibilityRole="button"
          accessibilityLabel={empresa?.logo ? 'Trocar logo' : 'Adicionar logo'}
          style={{ height: 120, borderWidth: 1, borderStyle: 'dashed', borderColor: cor.linha, borderRadius: 6, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
        >
          {enviandoLogo ? (
            <ActivityIndicator color={cor.carbono} />
          ) : empresa?.logo ? (
            <Image source={{ uri: urlArquivo(empresa.logo) }} style={{ width: '90%', height: 100 }} contentFit="contain" />
          ) : (
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Feather name="image" size={24} color={cor.suave} />
              <T v="pequeno">{admin ? 'Toque para adicionar a logo' : 'Sem logo'}</T>
            </View>
          )}
        </Pressable>
        {admin && !!empresa?.logo && (
          <Botao
            titulo="Remover logo"
            variante="fantasma"
            pequeno
            style={{ alignSelf: 'flex-start' }}
            onPress={() => api.delete('/empresa/logo').then(() => api.get<Empresa>('/empresa')).then(aplicar).catch((e) => avisar.erro(mensagemErro(e)))}
          />
        )}
      </Secao>
      <Secao titulo="Dados que aparecem no orçamento">
        {campo('nome', 'Nome da empresa')}
        <Controller control={f.control} name="cpfCnpj" render={({ field, fieldState }) => <Campo rotulo="CPF/CNPJ" value={field.value} onChangeText={(v) => field.onChange(formatarCpfCnpj(v))} erro={fieldState.error?.message} keyboardType="number-pad" editable={admin} />} />
        {campo('endereco', 'Endereço')}
        <Controller control={f.control} name="telefone" render={({ field, fieldState }) => <Campo rotulo="Telefone" value={field.value} onChangeText={(v) => field.onChange(formatarTelefone(v))} erro={fieldState.error?.message} keyboardType="phone-pad" editable={admin} />} />
        {campo('email', 'E-mail', { keyboardType: 'email-address', autoCapitalize: 'none' })}
        {campo('responsavel', 'Responsável')}
      </Secao>
      <Secao titulo="Padrões dos orçamentos novos">
        {campo('validadePadraoDias', 'Validade (dias)', { keyboardType: 'number-pad' })}
        {campo('observacoesPadrao', 'Observações', { multiline: true })}
      </Secao>
      <Secao titulo="Estoque">
        <Controller
          control={f.control}
          name="permitirSemEstoque"
          render={({ field }) => <Caixa marcado={field.value} aoMudar={field.onChange} desativado={!admin} rotulo="Permitir aprovar orçamentos sem peças suficientes no estoque" />}
        />
        <T v="pequeno">O sistema avisa a falta, e a quantidade pode ficar negativa até a reposição. Desmarcado, a aprovação é bloqueada.</T>
      </Secao>
    </Tela>
  );
}
