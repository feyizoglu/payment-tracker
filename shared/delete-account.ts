// The name a deleted person keeps in shared events, in the language they used. Kept out of
// ./i18n: that is a client module, and the server cannot call into it.
export function deletedUserLabel(lang: unknown): string {
  return lang === "tr" ? "Silinen kullanıcı" : "Deleted user";
}

// Keyboards differ on the Turkish i, so "SİL", "SIL" and "sil" are one word here.
const plain = (text: string) => text.trim().replace(/[İIı]/g, "i").toLowerCase();

export function confirmsDelete(typed: string, word: string): boolean {
  return plain(typed) === plain(word);
}
