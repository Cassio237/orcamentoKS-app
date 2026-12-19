import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import { itemEstoqueSchema, type ItemEstoque } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { avisar } from '@/lib/avisos';
import { useSalvarItemEstoque } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { numeroParaCampo, paraNumero } from '@/lib/utils';
import { Botao, Campo, Carregando, Secao, T } from '@/components/ui';
import { Tela } from '@/components/Tela';

interface Form { nome: string; codigo: string; unidade: string; precoUnitario: string; quantidadeEstoque: string }

export default function EditarItem() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useQuery({ queryKey: ['estoque', id], queryFn: () => api.get<ItemEstoque>(`/estoque/${id}`), enabled: !!id });
  if (id && q.isLoading) return <Carregando />;
  return <Formulario item={q.data} />;
}

function Formulario({ item }: { item?: ItemEstoque }) {
  const salvar = useSalvarItemEstoque();
  const f = useForm<Form>({
    defaultValues: item
      ? { nome: item.nome, codigo: item.codigo, unidade: item.unidade, precoUnitario: numeroParaCampo(item.precoUnitario), quantidadeEstoque: numeroParaCampo(item.quantidadeEstoque) }
      : { nome: '', codigo: '', unidade: 'UN', precoUnitario: '', quantidadeEstoque: '0' },
  });

  const enviar = f.handleSubmit(async (d) => {
    const dados = { ...d, precoUnitario: paraNumero(d.precoUnitario), quantidadeEstoque: paraNumero(d.quantidadeEstoque) };
    const r = itemEstoqueSchema.safeParse(dados);
    if (!r.success) {
      for (const issue of r.error.issues) f.setError(issue.path.join('.') as keyof Form, { message: issue.message });
      return;
    }
    try {
      await salvar.mutateAsync({ id: item?.id, dados });
      avisar.ok(item ? 'Item atualizado' : 'Item cadastrado');
      router.back();
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  const campo = (name: keyof Form, rotulo: string, extra: object = {}) => (
    <Controller control={f.control} name={name} render={({ field, fieldState }) => <Campo rotulo={rotulo} value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} {...extra} />} />
  );

  return (
    <>
      <Stack.Screen options={{ title: item ? 'Editar item' : 'Novo item' }} />
      <Tela rodape={<Botao titulo={item ? 'Salvar alterações' : 'Cadastrar item'} onPress={enviar} carregando={f.formState.isSubmitting} />}>
        <Secao>
          {campo('nome', 'Nome')}
          {campo('codigo', 'Código (opcional)', { autoCapitalize: 'characters' })}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>{campo('precoUnitario', 'Preço unitário (R$)', { keyboardType: 'decimal-pad' })}</View>
            <View style={{ width: 110 }}>{campo('unidade', 'Unidade', { autoCapitalize: 'characters', maxLength: 10 })}</View>
          </View>
          {!item && campo('quantidadeEstoque', 'Quantidade inicial', { keyboardType: 'decimal-pad' })}
          {item && <T v="pequeno">Para mudar a quantidade, use “Ajustar estoque” na tela do item. Assim fica registrado no histórico.</T>}
        </Secao>
      </Tela>
    </>
  );
}
