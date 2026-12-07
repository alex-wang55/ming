import { describe, it, expect } from "vitest";
import { foldPinyin, matchesWord } from "./search";

const nihao = { chinese: "你好", pinyin: "nǐ hǎo", meaning: "hello" };
const green = { chinese: "绿", pinyin: "lǜ", meaning: "green" };

describe("foldPinyin", () => {
  it("drops tone marks, spaces, tone numbers, and case", () => {
    expect(foldPinyin("Nǐ hǎo")).toBe("nihao");
    expect(foldPinyin("ni3 hao3")).toBe("nihao");
    expect(foldPinyin("lǜ")).toBe("lu");
  });

  it("treats missing text as empty", () => {
    expect(foldPinyin(null)).toBe("");
    expect(foldPinyin(undefined)).toBe("");
  });
});

describe("matchesWord", () => {
  it("finds pinyin typed without tone marks", () => {
    for (const q of ["ni", "ni hao", "nihao", "NI HAO", "ni3hao3", "nǐ hǎo", "hao"]) {
      expect(matchesWord(nihao, q), q).toBe(true);
    }
    expect(matchesWord(green, "lu")).toBe(true);
  });

  it("finds characters and meanings", () => {
    expect(matchesWord(nihao, "你")).toBe(true);
    expect(matchesWord(nihao, "Hello")).toBe(true);
  });

  it("does not match everything on an empty or digits-only query", () => {
    expect(matchesWord(nihao, "")).toBe(false);
    expect(matchesWord(nihao, "  ")).toBe(false);
    expect(matchesWord(nihao, "3")).toBe(false);
    expect(matchesWord(nihao, "xyz")).toBe(false);
  });

  it("copes with words missing pinyin or meaning", () => {
    expect(matchesWord({ chinese: "好" }, "hao")).toBe(false);
    expect(matchesWord({ chinese: "好" }, "好")).toBe(true);
  });
});
