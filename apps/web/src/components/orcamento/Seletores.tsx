import { useState } from 'react';
import { formatarCpfCnpj, formatarMoeda, type Cliente, type ItemEstoque } from '@orcamentoks/shared';
import { useClientes, useEstoque } from '@/lib/consultas';
import { useDebounce } from '@/hooks/useDebounce';
import { cn, formatarQtd } from '@/lib/utils';
import { Dialogo } from '@/components/ui/dialogo';
import { Busca, Carregando, Tabela } from '@/components/ui/diversos';

export function SeletorCliente({ aberto, aoMudar, aoEscolher }: { aberto: boolean; aoMudar: (a: boolean) => void; aoEscolher: (c: Cliente) => void }) {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const q = useClientes({ busca: buscaD, porPagina: 30 });
  return (
    <Dialogo aberto={aberto} aoMudar={aoMudar} titulo="Carregar cliente" descricao="Escolha um cliente cadastrado para preencher os dados.">
      <Busca valor={busca} aoMudar={setBusca} placeholder="Buscar por nome ou CPF/CNPJ" className="mb-3" />
      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        <p className="py-8 text-suave">{busca ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado ainda. Preencha os dados no orçamento e marque "Salvar no cadastro".'}</p>
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-md border border-linha">
          {q.data.dados.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  aoEscolher(c);
                  aoMudar(false);
                }}
                className="flex w-full flex-col items-start px-4 py-3 text-left hover:bg-carbono-claro/50 focus-visible:bg-carbono-claro/50"
              >
                <span className="font-medium">{c.razaoSocial}</span>
                <span className="num text-[13px] text-suave">{formatarCpfCnpj(c.cpfCnpj)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialogo>
  );
}

export function SeletorEstoque({ aberto, aoMudar, aoEscolher }: { aberto: boolean; aoMudar: (a: boolean) => void; aoEscolher: (i: ItemEstoque) => void }) {
  const [busca, setBusca] = useState('');
  const buscaD = useDebounce(busca);
  const q = useEstoque({ busca: buscaD, porPagina: 50 });
  return (
    <Dialogo aberto={aberto} aoMudar={aoMudar} titulo="Selecionar peça do estoque" largura="lg">
      <Busca valor={busca} aoMudar={setBusca} placeholder="Buscar por nome ou código" className="mb-3" />
      {q.isLoading ? (
        <Carregando />
      ) : !q.data?.dados.length ? (
        <p className="py-8 text-suave">{busca ? 'Nenhum item encontrado.' : 'Nenhum item cadastrado no estoque ainda.'}</p>
      ) : (
        <Tabela>
          <thead>
            <tr>
              <th>Nome</th>
              <th className="text-right">Preço</th>
              <th className="text-right">Em estoque</th>
              <th className="text-right">Reservado</th>
              <th className="text-right">Disponível</th>
            </tr>
          </thead>
          <tbody>
            {q.data.dados.map((i) => (
              <tr
                key={i.id}
                tabIndex={0}
                className="cursor-pointer hover:bg-carbono-claro/50 focus-visible:bg-carbono-claro/50"
                onClick={() => {
                  aoEscolher(i);
                  aoMudar(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    aoEscolher(i);
                    aoMudar(false);
                  }
                }}
              >
                <td>
                  <span className="font-medium">{i.nome}</span>
                  {i.codigo && <span className="ml-2 text-[13px] text-suave">{i.codigo}</span>}
                </td>
                <td className="num text-right">{formatarMoeda(i.precoUnitario)}</td>
                <td className="num text-right">{formatarQtd(i.quantidadeEstoque)}</td>
                <td className="num text-right">{formatarQtd(i.quantidadeReservada)}</td>
                <td className={cn('num text-right font-medium', i.quantidadeDisponivel <= 0 && 'text-perigo')}>
                  {formatarQtd(i.quantidadeDisponivel)} {i.unidade}
                </td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </Dialogo>
  );
}
