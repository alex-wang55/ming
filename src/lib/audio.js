import { useState, useCallback } from "react";
import { postJSON } from "@/lib/api";

const cache = new Map();
const MAX_CACHED = 100;
let current = null;
let utterance = null; // kept referenced: Chrome can drop one mid-sentence otherwise

// "server": Google TTS through /api/tts, which needs a signed-in user.
// "browser": the device's own voices, for the demo, where nobody is signed in.
let source = "server";
export function setSpeechSource(next) {
  source = next;
}

// Plays Mandarin TTS for `text`. Resolves when playback ends or is interrupted.
export async function speak(text) {
  const key = text.trim();
  if (!key) return;
  if (source === "browser") return speakInBrowser(key);

  let src = cache.get(key);
  if (!src) {
    const res = await postJSON("/api/tts", { text: key });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.audio) throw new Error(data.error || "Audio unavailable");
    src = `data:audio/mp3;base64,${data.audio}`;
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value);
    cache.set(key, src);
  }

  if (current) current.pause();
  const audio = new Audio(src);
  current = audio;
  await new Promise((resolve, reject) => {
    audio.onended = resolve;
    audio.onpause = resolve;
    audio.onerror = () => reject(new Error("Playback failed"));
    audio.play().catch(reject);
  });
}

function speakInBrowser(text) {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
    return Promise.reject(new Error("Speech isn't available in this browser"));
  }
  if (current) current.pause();
  if (synth.speaking || synth.pending) synth.cancel();

  const voices = synth.getVoices();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.voice = voices.find((v) => /^zh[-_]CN/i.test(v.lang)) || voices.find((v) => /^zh/i.test(v.lang)) || null;
  u.rate = 0.85;
  utterance = u;
  return new Promise((resolve, reject) => {
    u.onend = resolve;
    // Starting another word cancels this one; that's not a failure.
    u.onerror = (e) =>
      e.error === "interrupted" || e.error === "canceled" ? resolve() : reject(new Error(e.error || "Speech failed"));
    synth.speak(u);
  });
}

// [playingText, play] — tracks which text is currently playing for UI state.
export function useSpeaker() {
  const [playing, setPlaying] = useState(null);
  const play = useCallback(async (text) => {
    setPlaying(text);
    try {
      await speak(text);
    } catch (err) {
      console.warn(err);
    } finally {
      setPlaying((p) => (p === text ? null : p));
    }
  }, []);
  return [playing, play];
}
