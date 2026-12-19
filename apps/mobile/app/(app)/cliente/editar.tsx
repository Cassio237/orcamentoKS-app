import { Alert, Linking, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { clienteSchema, formatarCpfCnpj, formatarTelefone, somenteDigitos, type Cliente, type ClienteInput } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { avisar } from '@/lib/avisos';
import { useExcluirCliente, useSalvarCliente } from '@/lib/consultas';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao, BotaoIcone, Campo, Carregando, Secao } from '@/components/ui';
import { Tela } from '@/components/Tela';
import { cor } from '@/lib/tema';

export default function EditarCliente() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useQuery({ queryKey: ['clientes', id], queryFn: () => api.get<Cliente>(`/clientes/${id}`), enabled: !!id });
  if (id && q.isLoading) return <Carregando />;
  return <Form cliente={q.data} />;
}

function Form({ cliente }: { cliente?: Cliente }) {
  const salvar = useSalvarCliente();
  const excluir = useExcluirCliente();
  const f = useForm<ClienteInput>({
    resolver: zodResolver(clienteSchema),
    defaultValues: cliente ? { ...cliente, cpfCnpj: formatarCpfCnpj(cliente.cpfCnpj) } : { cpfCnpj: '', razaoSocial: '', endereco: '', telefone: '', email: '' },
  });

  const enviar = f.handleSubmit(async (dados) => {
    try {
      await salvar.mutateAsync({ id: cliente?.id, dados });
      avisar.ok(cliente ? 'Cliente atualizado' : 'Cliente cadastrado');
      router.back();
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  const confirmarExclusao = () =>
    Alert.alert(`Excluir ${cliente!.razaoSocial}?`, 'Os orçamentos já feitos para este cliente continuam com os dados dele.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => excluir.mutate(cliente!.id, { onSuccess: () => { avisar.ok('Cliente excluído'); router.back(); } }) },
    ]);

  const tel = f.watch('telefone');
  const digitosTel = somenteDigitos(tel ?? '');

  return (
    <>
      <Stack.Screen
        options={{
          title: cliente ? 'Editar cliente' : 'Novo cliente',
          headerRight: () => (cliente ? <BotaoIcone icone="trash-2" rotulo="Excluir cliente" corIcone={cor.branco} onPress={confirmarExclusao} /> : null),
        }}
      />
      <Tela rodape={<Botao titulo={cliente ? 'Salvar alterações' : 'Cadastrar cliente'} onPress={enviar} carregando={f.formState.isSubmitting} />}>
        <Secao>
          <Controller control={f.control} name="cpfCnpj" render={({ field, fieldState }) => <Campo rotulo="CPF/CNPJ" value={field.value} onChangeText={(v) => field.onChange(formatarCpfCnpj(v))} erro={fieldState.error?.message} keyboardType="number-pad" />} />
          <Controller control={f.control} name="razaoSocial" render={({ field, fieldState }) => <Campo rotulo="Nome / Razão social" value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} />} />
          <Controller control={f.control} name="endereco" render={({ field, fieldState }) => <Campo rotulo="Endereço" value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} />} />
          <Controller control={f.control} name="telefone" render={({ field, fieldState }) => <Campo rotulo="Telefone" value={field.value} onChangeText={(v) => field.onChange(formatarTelefone(v))} erro={fieldState.error?.message} keyboardType="phone-pad" />} />
          <Controller control={f.control} name="email" render={({ field, fieldState }) => <Campo rotulo="E-mail" value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} keyboardType="email-address" autoCapitalize="none" />} />
        </Secao>
        {cliente && digitosTel.length >= 10 && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Botao titulo="Ligar" icone="phone" variante="secundario" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${digitosTel}`)} />
            <Botao titulo="WhatsApp" icone="message-circle" variante="secundario" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/55${digitosTel}`)} />
          </View>
        )}
      </Tela>
    </>
  );
}
