import { describe, expect, it } from "vitest";
import {
  demoLearner,
  wordsFromReply,
  scriptFor,
  nextReply,
  LESSON_REPLIES,
  STARTER_REPLIES,
  REGION_REPLIES,
} from "./demo";
import { LESSONS } from "./lessons";
import { REGIONS } from "./regions";
import { STARTERS } from "./goals";
import { parseToneTags } from "./tags";
import { computeStreak } from "./streak";
import { isDue } from "./review";
import { localDateKey } from "./dates";

const ALL_REPLIES = [
  ...Object.values(LESSON_REPLIES).flat(),
  ...Object.values(STARTER_REPLIES).flat(),
  ...Object.values(REGION_REPLIES),
];

describe("demo replies", () => {
  it("tag every word with one tone per syllable, at most 5 a reply", () => {
    for (const reply of ALL_REPLIES) {
      const tags = parseToneTags(reply);
      expect(tags.length).toBeLessThanOrEqual(5);
      // Every tag in the text must parse; a typo would leave it on screen.
      expect(reply.match(/\[TONE:/g)?.length || 0).toBe(tags.length);
      for (const tag of tags) {
        // One character is one syllable, except the 儿 that only adds an "r".
        const syllables = [...tag.hanzi].filter((c) => c !== "儿").length;
        expect(tag.tones, tag.hanzi).toHaveLength(syllables);
        expect(tag.tones.every((n) => n >= 1 && n <= 5), tag.hanzi).toBe(true);
      }
    }
  });

  it("cover the first week, every starter and every map region", () => {
    for (const lesson of LESSONS[0].lessons) expect(LESSON_REPLIES[lesson.id]?.length, lesson.id).toBeGreaterThan(1);
    for (const s of STARTERS) expect(STARTER_REPLIES[s.id]?.length, s.id).toBeGreaterThan(1);
    for (const r of REGIONS) expect(REGION_REPLIES[r.id], r.id).toBeTruthy();
  });
});

describe("scriptFor", () => {
  it("plays a lesson's replies in order, then its ending", () => {
    const s = scriptFor({ lessonId: "numbers" });
    expect(nextReply(s)).toBe(LESSON_REPLIES.numbers[0]);
    expect(nextReply(s)).toBe(LESSON_REPLIES.numbers[1]);
    const end = nextReply(s);
    expect(end).toMatch(/Complete/);
    expect(nextReply(s)).toBe(end);
  });

  it("says so when a lesson isn't scripted", () => {
    expect(nextReply(scriptFor({ lessonId: "emergencies" }))).toMatch(/^\*\*Emergencies\*\*/);
  });

  it("matches the chat starters and falls back for anything else", () => {
    const starter = STARTERS.find((s) => s.id === "order");
    expect(nextReply(scriptFor({ prompt: starter.prompt }))).toBe(STARTER_REPLIES.order[0]);
    expect(nextReply(scriptFor({ prompt: "What's the weather like?" }))).toMatch(/pre-written/);
  });
});

describe("demoLearner", () => {
  const now = new Date(2026, 11, 5, 15, 0);
  const learner = demoLearner(now);

  it("has a streak that today's first message extends", () => {
    const today = localDateKey(now);
    expect(learner.activity.some((a) => a.date === today)).toBe(false);
    const streak = computeStreak(learner.activity, now);
    expect(streak).toBeGreaterThan(0);
    expect(computeStreak([{ date: today, count: 1 }, ...learner.activity], now)).toBe(streak + 1);
  });

  it("has words to review and words that can wait", () => {
    const due = learner.words.filter((w) => isDue(w, now.getTime()));
    expect(due.length).toBeGreaterThan(0);
    expect(due.length).toBeLessThan(learner.words.length);
  });

  it("lists words newest first, with a deadline ahead", () => {
    const created = learner.words.map((w) => w.created_at);
    expect(created).toEqual([...created].sort().reverse());
    expect(learner.profile.deadline_date > localDateKey(now)).toBe(true);
  });
});

describe("wordsFromReply", () => {
  it("adds only words the learner doesn't have, due tomorrow", () => {
    const now = Date.UTC(2026, 11, 5);
    const reply = "Hi [TONE:你好|nǐ hǎo|33|hello] and [TONE:块|kuài|4|yuan] [TONE:块|kuài|4|yuan]";
    const added = wordsFromReply(reply, [{ chinese: "你好" }], now);
    expect(added.map((w) => w.chinese)).toEqual(["块"]);
    expect(new Date(added[0].next_review).getTime() - now).toBe(24 * 60 * 60 * 1000);
  });
});
