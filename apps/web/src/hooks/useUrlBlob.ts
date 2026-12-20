import { useEffect, useState } from 'react';

/** Endereço temporário para mostrar um Blob em <img>, liberado da memória quando não é mais usado. */
export function useUrlBlob(blob: Blob | null | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
