import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError, mensagemErro } from './api';
import { avisar } from './avisos';

/** Mostra os erros de validação vindos da API nos campos certos do formulário. */
export function aplicarErrosApi<T extends FieldValues>(erro: unknown, setError: UseFormSetError<T>) {
  if (erro instanceof ApiError && erro.campos && Object.keys(erro.campos).length) {
    for (const [campo, msg] of Object.entries(erro.campos)) setError(campo as Path<T>, { message: msg });
    avisar.erro('Confira os campos destacados.');
    return;
  }
  avisar.erro(mensagemErro(erro));
}
