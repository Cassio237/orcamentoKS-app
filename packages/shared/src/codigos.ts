/** "Cód. SV-0001 · Cód. externo AB-9". Texto vazio se não houver nenhum código. */
export const formatarCodigos = (x: { codigo?: string | null; codigoExterno?: string | null }) =>
  [x.codigo && `Cód. ${x.codigo}`, x.codigoExterno && `Cód. externo ${x.codigoExterno}`].filter(Boolean).join(' · ');
