// Learners type pinyin the way their keyboard allows: "ni hao", "nihao", "ni3 hao3".
// Folding drops tone marks, spaces, and tone numbers, so all of those find "nǐ hǎo".
// Tone marks come apart under NFD, and ü becomes u the same way.
export function foldPinyin(text) {
  return (text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s\d]/g, "")
    .toLowerCase();
}

export function matchesWord(word, query) {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const pinyin = foldPinyin(q);
  return (
    Boolean(word.chinese?.includes(q)) ||
    (pinyin !== "" && foldPinyin(word.pinyin).includes(pinyin)) ||
    Boolean(word.meaning?.toLowerCase().includes(q))
  );
}
