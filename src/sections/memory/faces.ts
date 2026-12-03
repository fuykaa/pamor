// Semua gambar di folder wajah ikut terpakai; menambah wajah cukup dengan menaruh berkasnya.
const files = import.meta.glob<string>('../../assets/wajah/*.{webp,jpg,jpeg,png}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const urls = new Map(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]),
);

export const FACE_IDS: readonly string[] = [...urls.keys()];

export const faceUrl = (id: string) => urls.get(id) ?? '';
