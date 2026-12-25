import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { itemEstoqueSchema, type ItemEstoque } from '@orcamentoks/shared';
import { api, mensagemErro, urlArquivo, type ArquivoLocal } from '@/lib/api';
import { avisar } from '@/lib/avisos';
import { useFotoItemEstoque, useSalvarItemEstoque } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { escolherFotos, type OrigemFoto } from '@/lib/fotos';
import { cor, raio } from '@/lib/tema';
import { numeroParaCampo, paraNumero } from '@/lib/utils';
import { Botao, Campo, Carregando, Secao, T } from '@/components/ui';
import { BotoesFoto } from '@/components/BotoesFoto';
import { Tela } from '@/components/Tela';

interface Form { nome: string; codigo: string; codigoExterno: string; informacoes: string; unidade: string; precoUnitario: string; quantidadeEstoque: string }

export default function EditarItem() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useQuery({ queryKey: ['estoque', id], queryFn: () => api.get<ItemEstoque>(`/estoque/${id}`), enabled: !!id });
  if (id && q.isLoading) return <Carregando />;
  return <Formulario item={q.data} />;
}

function Formulario({ item }: { item?: ItemEstoque }) {
  const salvar = useSalvarItemEstoque();
  const salvarFoto = useFotoItemEstoque();
  // undefined: sem mudança; null: remover a atual; arquivo: enviar ao salvar
  const [foto, setFoto] = useState<ArquivoLocal | null | undefined>();
  const [preparando, setPreparando] = useState(false);
  const uriFoto = foto === undefined ? urlArquivo(item?.foto) : foto?.uri;
  const f = useForm<Form>({
    defaultValues: item
      ? { nome: item.nome, codigo: item.codigo, codigoExterno: item.codigoExterno, informacoes: item.informacoes, unidade: item.unidade, precoUnitario: numeroParaCampo(item.precoUnitario), quantidadeEstoque: '0' /* ignorada na edição; pode estar negativa */ }
      : { nome: '', codigo: '', codigoExterno: '', informacoes: '', unidade: 'UN', precoUnitario: '', quantidadeEstoque: '0' },
  });

  const escolherFoto = async (origem: OrigemFoto) => {
    try {
      const [preparar] = await escolherFotos(origem);
      if (!preparar) return;
      setPreparando(true);
      setFoto(await preparar());
    } catch (e) {
      avisar.erro(mensagemErro(e));
    } finally {
      setPreparando(false);
    }
  };

  const enviar = f.handleSubmit(async (d) => {
    const dados = { ...d, precoUnitario: paraNumero(d.precoUnitario), quantidadeEstoque: paraNumero(d.quantidadeEstoque) };
    const r = itemEstoqueSchema.safeParse(dados);
    if (!r.success) {
      for (const issue of r.error.issues) f.setError(issue.path.join('.') as keyof Form, { message: issue.message });
      return;
    }
    try {
      const salvo = await salvar.mutateAsync({ id: item?.id, dados });
      try {
        if (foto || (foto === null && item?.foto)) await salvarFoto.mutateAsync({ id: salvo.id, foto });
        avisar.ok(item ? 'Item atualizado' : 'Item cadastrado');
      } catch (e) {
        // O item já foi salvo: volta mesmo assim, para não cadastrar de novo ao repetir
        avisar.erro(`O item foi salvo, mas a foto não foi atualizada: ${mensagemErro(e)}`);
      }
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
      <Tela rodape={<Botao titulo={item ? 'Salvar alterações' : 'Cadastrar item'} onPress={enviar} carregando={f.formState.isSubmitting} disabled={preparando} />}>
        <Secao titulo="Foto">
          {!!uriFoto && <Image source={{ uri: uriFoto }} style={{ height: 200, borderRadius: raio.sm, backgroundColor: cor.fundo }} contentFit="contain" accessibilityLabel="Foto do item" />}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <BotoesFoto aoEscolher={escolherFoto} desativado={preparando} />
            {!!uriFoto && <Botao titulo="Remover" variante="fantasma" pequeno onPress={() => setFoto(null)} />}
          </View>
        </Secao>
        <Secao>
          {campo('nome', 'Nome')}
          {campo('codigo', 'Código interno', { autoCapitalize: 'characters', dica: item ? undefined : 'Deixe vazio para gerar automaticamente' })}
          {campo('codigoExterno', 'Código externo (opcional)', { autoCapitalize: 'characters', dica: 'Do fabricante ou fornecedor' })}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>{campo('precoUnitario', 'Preço unitário (R$)', { keyboardType: 'decimal-pad' })}</View>
            <View style={{ width: 110 }}>{campo('unidade', 'Unidade', { autoCapitalize: 'characters', maxLength: 10 })}</View>
          </View>
          {!item && campo('quantidadeEstoque', 'Quantidade inicial', { keyboardType: 'decimal-pad' })}
          {campo('informacoes', 'Informações (opcional)', { multiline: true, placeholder: 'Medidas, aplicação, fornecedor…' })}
          {item && <T v="pequeno">Para mudar a quantidade, use “Ajustar estoque” na tela do item. Assim fica registrado no histórico.</T>}
        </Secao>
      </Tela>
    </>
  );
}
