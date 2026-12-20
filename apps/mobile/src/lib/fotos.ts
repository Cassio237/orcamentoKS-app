import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ArquivoLocal } from './api';

const LADO_MAX = 1600;

/** Reduz para no máximo 1600px e converte para JPG: fotos de vários MB caem para algumas centenas de KB. */
async function preparar(a: ImagePicker.ImagePickerAsset): Promise<ArquivoLocal> {
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > LADO_MAX) ctx.resize(a.width >= a.height ? { width: LADO_MAX } : { height: LADO_MAX });
  const img = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return { uri: img.uri, nome: 'foto.jpg', tipo: 'image/jpeg' };
}

export type OrigemFoto = 'camera' | 'galeria';

/**
 * Abre a câmera ou a galeria. Devolve uma função por foto, para prepará-las uma de cada vez
 * (várias fotos grandes abertas juntas podem esgotar a memória do aparelho). Lista vazia: a pessoa cancelou.
 */
export async function escolherFotos(origem: OrigemFoto, limite = 1): Promise<(() => Promise<ArquivoLocal>)[]> {
  let r: ImagePicker.ImagePickerResult;
  if (origem === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) throw new Error('Permita o uso da câmera nas configurações do aparelho.');
    r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  } else {
    r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: limite > 1, selectionLimit: limite, orderedSelection: true });
  }
  return (r.assets ?? []).slice(0, limite).map((a) => () => preparar(a));
}
