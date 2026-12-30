import type { PlaceId } from "./layout";

// Adresele fotografiilor jocului și descărcarea lor. Stau separat de motor ca pagina să le poată cere din prima clipă, cât
// încă vine codul jocului. Când se schimbă un fișier, crește VERSION: altfel telefonul ar păstra varianta veche.

const VERSION = 2;
export const versioned = (path: string) => `${path}?v=${VERSION}`;

const kept = new Map<string, Promise<Blob>>();
export function grab(url: string): Promise<Blob> {
  let file = kept.get(url);
  if (!file) {
    file = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return response.blob();
    });
    file.catch(() => kept.delete(url)); // la următoarea încercare se cere din nou
    kept.set(url, file);
  }
  return file;
}

const small = (mobile: boolean) => (mobile ? "-s" : "");
export const skyFile = (name: string, mobile: boolean) => versioned(`sky/${name}${small(mobile)}.webp`);
export const materialFile = (kind: "c" | "n", mobile: boolean) => versioned(`material-${kind}${small(mobile)}.webp`);
export const lightFile = (place: PlaceId, kind: "bounce" | "open") => versioned(`light/${place}-${kind}.webp`);

export const filesFor = (place: PlaceId, mobile: boolean) => [
  skyFile(`${place}-a`, mobile), materialFile("c", mobile), materialFile("n", mobile), lightFile(place, "bounce"), lightFile(place, "open"), skyFile(`${place}-b`, mobile), skyFile("dusk", mobile),
];
