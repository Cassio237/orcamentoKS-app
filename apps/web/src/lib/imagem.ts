const LADO_MAX = 1600;

/** Reduz a foto para no máximo 1600px e converte para JPG: foto de celular cai de vários MB para algumas centenas de KB. */
export async function prepararFoto(arquivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(arquivo).catch(() => {
    throw new Error(`Não foi possível ler "${arquivo.name}". Use PNG, JPG ou WEBP.`);
  });
  const escala = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * escala));
  canvas.height = Math.max(1, Math.round(bmp.height * escala));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // JPG não tem transparência
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('Não foi possível preparar a foto.'))), 'image/jpeg', 0.85));
}
