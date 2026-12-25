import { Alert } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { servicoSchema, type Servico } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { avisar } from '@/lib/avisos';
import { useExcluirServico, useSalvarServico } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { numeroParaCampo, paraNumero } from '@/lib/utils';
import { cor } from '@/lib/tema';
import { Botao, BotaoIcone, Campo, Carregando, Secao, Vazio } from '@/components/ui';
import { Tela } from '@/components/Tela';

interface Form { nome: string; codigo: string; codigoExterno: string; precoBase: string }

export default function EditarServico() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useQuery({ queryKey: ['servicos', id], queryFn: () => api.get<Servico>(`/servicos/${id}`), enabled: !!id });
  if (id && q.isLoading) return <Carregando />;
  if (id && !q.data) return <Tela><Vazio titulo="Serviço não encontrado" /></Tela>;
  return <Formulario servico={q.data} />;
}

function Formulario({ servico }: { servico?: Servico }) {
  const salvar = useSalvarServico();
  const excluir = useExcluirServico();
  const f = useForm<Form>({
    defaultValues: servico
      ? { nome: servico.nome, codigo: servico.codigo, codigoExterno: servico.codigoExterno, precoBase: numeroParaCampo(servico.precoBase) }
      : { nome: '', codigo: '', codigoExterno: '', precoBase: '' },
  });

  const enviar = f.handleSubmit(async (d) => {
    const dados = { ...d, precoBase: paraNumero(d.precoBase) };
    const r = servicoSchema.safeParse(dados);
    if (!r.success) {
      for (const issue of r.error.issues) f.setError(issue.path.join('.') as keyof Form, { message: issue.message });
      return;
    }
    try {
      await salvar.mutateAsync({ id: servico?.id, dados });
      avisar.ok(servico ? 'Serviço atualizado' : 'Serviço cadastrado');
      router.back();
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  const confirmarExclusao = () =>
    Alert.alert(`Excluir ${servico!.nome}?`, 'Orçamentos que usam este serviço mantêm a descrição e o valor.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => excluir.mutate(servico!.id, { onSuccess: () => { avisar.ok('Serviço excluído'); router.back(); } }) },
    ]);

  const campo = (name: keyof Form, rotulo: string, extra: object = {}) => (
    <Controller control={f.control} name={name} render={({ field, fieldState }) => <Campo rotulo={rotulo} value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} {...extra} />} />
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: servico ? 'Editar serviço' : 'Novo serviço',
          headerRight: () => (servico ? <BotaoIcone icone="trash-2" rotulo="Excluir serviço" corIcone={cor.branco} onPress={confirmarExclusao} /> : null),
        }}
      />
      <Tela rodape={<Botao titulo={servico ? 'Salvar alterações' : 'Cadastrar serviço'} onPress={enviar} carregando={f.formState.isSubmitting} />}>
        <Secao>
          {campo('nome', 'Nome')}
          {campo('precoBase', 'Preço base (R$)', { keyboardType: 'decimal-pad' })}
          {campo('codigo', 'Código interno', { autoCapitalize: 'characters', dica: servico ? undefined : 'Deixe vazio para gerar automaticamente' })}
          {campo('codigoExterno', 'Código externo (opcional)', { autoCapitalize: 'characters' })}
        </Secao>
      </Tela>
    </>
  );
}
