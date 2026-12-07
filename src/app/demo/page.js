"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import { useSettings } from "@/lib/settings";
import { speak, setSpeechSource } from "@/lib/audio";
import { localDateKey } from "@/lib/dates";
import { isDue, nextReview } from "@/lib/review";
import { computeStreak } from "@/lib/streak";
import { parseToneTags } from "@/lib/tags";
import { regionPrompt } from "@/lib/regions";
import { demoLearner, wordsFromReply, scriptFor, nextReply } from "@/lib/demo";
import AppShell from "@/components/AppShell";
import LoadingScreen from "@/components/LoadingScreen";

const THINKING_MS = 650;
const STREAM_STEP_MS = 16;
const STREAM_CHARS = 5;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// /demo: the app with a sample learner, for anyone who wants to look around before
// signing up. Everything lives in memory and resets on reload. Ming's replies are
// pre-written (lib/demo.js), so nothing here calls Supabase or the AI provider, and
// pronunciation uses the browser's own voices instead of /api/tts.
export default function DemoPage() {
  const [settings, updateSettings] = useSettings();
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState("learn");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [words, setWords] = useState([]);
  const [completedLessons, setCompletedLessons] = useState([]);
  const [activity, setActivity] = useState([]);
  const [currentLesson, setCurrentLesson] = useState(null);
  const [review, setReview] = useState(null);
  const [finished, setFinished] = useState(null);
  const script = useRef(null);
  const sending = useRef(false);
  const alive = useRef(true);

  // The sample data is relative to today in the visitor's time zone, which the server
  // can't know, so it's built after mount (a loading screen shows until then).
  useEffect(() => {
    alive.current = true;
    const learner = demoLearner();
    setProfile(learner.profile);
    setWords(learner.words);
    setCompletedLessons(learner.completedLessons);
    setActivity(learner.activity);
    setSpeechSource("browser");
    setReady(true);
    return () => {
      alive.current = false;
      setSpeechSource("server");
    };
  }, []);

  const streak = useMemo(() => computeStreak(activity), [activity]);

  async function sendMessage(text, base = messages) {
    const content = text.trim();
    if (!content || sending.current) return;
    sending.current = true;

    // A free chat picks its script from its first message: a starter, or the fallback.
    if (!script.current) script.current = scriptFor({ prompt: content });
    const reply = nextReply(script.current);
    const history = [...base, { role: "user", content }];
    setMessages(history);
    setLoading(true);

    await wait(THINKING_MS);
    // Written out a few characters at a time, like the real streamed replies.
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      for (let i = STREAM_CHARS; i < reply.length && alive.current; i += STREAM_CHARS) {
        setMessages([...history, { role: "assistant", content: reply.slice(0, i), streaming: true }]);
        await wait(STREAM_STEP_MS);
      }
    }
    if (!alive.current) return;

    setMessages([...history, { role: "assistant", content: reply }]);
    setLoading(false);
    sending.current = false;
    recordActivity();
    setWords((ws) => {
      const added = wordsFromReply(reply, ws);
      return added.length ? [...added, ...ws] : ws;
    });
    if (settings.autoplay) {
      const [first] = parseToneTags(reply);
      if (first) speak(first.hanzi).catch(() => {});
    }
  }

  function startConversation(prompt, { lesson = null, region = null } = {}) {
    if (sending.current) return;
    setCurrentLesson(lesson);
    script.current = scriptFor({ lessonId: lesson?.id, regionId: region?.id });
    setTab("chat");
    sendMessage(prompt, []);
  }

  function recordActivity() {
    const today = localDateKey();
    setActivity((rows) =>
      rows.some((r) => r.date === today)
        ? rows.map((r) => (r.date === today ? { ...r, count: r.count + 1 } : r))
        : [{ date: today, count: 1 }, ...rows]
    );
  }

  function handleFinishLesson() {
    if (!currentLesson) return;
    const next = [...new Set([...completedLessons, currentLesson.id])];
    setCompletedLessons(next);
    setFinished({ id: Date.now(), title: currentLesson.title, done: next.length });
    setCurrentLesson(null);
    // The chat stays, but more messages there are free chat now, not the lesson.
    script.current = scriptFor();
    setTab("learn");
    // Every 3rd lesson: a quick check on the most recent words, as in the real app.
    if (next.length % 3 === 0 && words.length) openReview("Quick check", words.slice(0, 3));
  }

  function openReview(title, list) {
    if (list.length) setReview({ id: Date.now(), title, words: list });
  }

  function startReview() {
    const due = words
      .filter((w) => isDue(w))
      .sort((a, b) => new Date(a.next_review) - new Date(b.next_review));
    openReview("Review", due.slice(0, 20));
  }

  function rateWord(word, rating) {
    const patch = nextReview(word, rating);
    setWords((ws) => ws.map((w) => (w.id === word.id ? { ...w, ...patch } : w)));
  }

  if (!ready) return <LoadingScreen />;

  return (
    <AppShell
      demo
      user={null}
      profile={profile}
      settings={settings}
      updateSettings={updateSettings}
      tab={tab}
      setTab={setTab}
      messages={messages}
      loading={loading}
      usageLeft={null}
      words={words}
      wordsLoading={false}
      completedLessons={completedLessons}
      streak={streak}
      activity={activity}
      currentLesson={currentLesson}
      review={review}
      onSend={(text) => sendMessage(text)}
      onStartLesson={(lesson) => startConversation(lesson.prompt, { lesson })}
      onStartRegion={(region) => startConversation(regionPrompt(region), { region })}
      onFinishLesson={handleFinishLesson}
      onStartReview={startReview}
      onRate={rateWord}
      onCloseReview={() => setReview(null)}
      onUpdateProfile={(patch) => setProfile((p) => ({ ...p, ...patch }))}
      finished={finished}
      onDismissFinished={() => setFinished(null)}
    />
  );
}
