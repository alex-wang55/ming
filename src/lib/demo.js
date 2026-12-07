// The sample learner and pre-written replies behind /demo, where people can look around
// Ming without an account. Nothing here touches Supabase or the AI provider.
// Replies follow Ming's own rules (lib/ai.js): Chinese with pinyin, a TONE tag for each
// new word (at most 5 a message), short, and ending with something for the learner to try.
import { localDateKey } from "./dates";
import { findLesson } from "./lessons";
import { STARTERS } from "./goals";
import { parseToneTags } from "./tags";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Saved words: [chinese, pinyin, meaning, days since added, next review (from now)].
// Three are due, so review can be tried straight away.
const SAMPLE_WORDS = [
  ["马", "mǎ", "horse", 11, -DAY],
  ["妈", "mā", "mom", 11, 6 * DAY],
  ["你好", "nǐ hǎo", "hello", 9, -2 * HOUR],
  ["谢谢", "xièxie", "thank you", 9, 2 * DAY],
  ["再见", "zàijiàn", "goodbye", 9, -30 * MINUTE],
  ["不客气", "bú kèqi", "you're welcome", 8, 4 * DAY],
  ["对不起", "duìbuqǐ", "sorry", 8, 5 * HOUR],
  ["请问", "qǐngwèn", "excuse me (to ask)", 7, DAY],
];

// Active days: [days ago, sessions]. Today is left out, so the first message the
// visitor sends extends the streak, just as it would for a real learner.
const SAMPLE_ACTIVITY = [
  [1, 2], [2, 1], [3, 3], [4, 1], [5, 2], [8, 1], [9, 2], [11, 1], [12, 1], [13, 2],
];

// Everything is relative to `now` in the visitor's time zone, so the page builds it
// in the browser rather than on the server.
export function demoLearner(now = new Date()) {
  const t = now.getTime();
  const daysFromNow = (n) => {
    const d = new Date(now);
    d.setDate(d.getDate() + n);
    return localDateKey(d);
  };
  return {
    profile: {
      goal_text: "Ordering food and getting around on a trip to Chengdu",
      deadline_date: daysFromNow(24),
      onboarding_skipped: false,
    },
    completedLessons: ["tones", "greetings"],
    activity: SAMPLE_ACTIVITY.map(([ago, count]) => ({ date: daysFromNow(-ago), count })),
    words: SAMPLE_WORDS.map(([chinese, pinyin, meaning, addedAgo, dueIn], i) => ({
      id: `demo-${chinese}`,
      chinese,
      pinyin,
      meaning,
      times_seen: 2 + (i % 3),
      last_seen: iso(t - DAY),
      next_review: iso(t + dueIn),
      created_at: iso(t - addedAgo * DAY),
    })).sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

// The words a reply tags as new, shaped like saved rows. Like the real app, a word the
// learner already has is skipped, and new words come up for review the next day.
export function wordsFromReply(reply, words, now = Date.now()) {
  const have = new Set(words.map((w) => w.chinese));
  const added = [];
  for (const tag of parseToneTags(reply)) {
    if (have.has(tag.hanzi)) continue;
    have.add(tag.hanzi);
    added.push({
      id: `demo-${tag.hanzi}`,
      chinese: tag.hanzi,
      pinyin: tag.pinyin,
      meaning: tag.meaning,
      times_seen: 1,
      last_seen: iso(now),
      next_review: iso(now + DAY),
      created_at: iso(now),
    });
  }
  return added;
}

// A conversation's replies, handed out one per learner message; then `end` for the rest.
export function scriptFor({ lessonId, regionId, prompt } = {}) {
  if (lessonId) {
    const lesson = findLesson(lessonId);
    return script(LESSON_REPLIES[lessonId] || [unscriptedLesson(lesson)], LESSON_END);
  }
  if (regionId && REGION_REPLIES[regionId]) return script([REGION_REPLIES[regionId]], CHAT_END);
  const starter = STARTERS.find((s) => s.prompt === prompt);
  if (starter && STARTER_REPLIES[starter.id]) return script(STARTER_REPLIES[starter.id], CHAT_END);
  return script([], UNSCRIPTED_CHAT);
}

export function nextReply(s) {
  return s.step < s.replies.length ? s.replies[s.step++] : s.end;
}

function script(replies, end) {
  return { replies, end, step: 0 };
}

function iso(ms) {
  return new Date(ms).toISOString();
}

function unscriptedLesson(lesson) {
  return `**${lesson?.title || "This lesson"}** is one Ming teaches live, shaped around your goal, so this demo doesn't script it. The Week 1 lessons are scripted: pick one of those from the Learn tab, or create a free account to take this one with the real Ming.`;
}

const LESSON_END = `That's as far as this demo lesson goes. In the full app, Ming keeps going, checks your answers and adjusts to how you're doing.

Tap **Complete** to finish the lesson, or create a free account to keep learning with the real Ming.`;

const CHAT_END = `That's as far as this demo conversation goes. In the full app, Ming keeps going, checks your answers and adjusts to how you're doing.

Try a lesson from the Learn tab or a region on the map, or create a free account to keep chatting with the real Ming.`;

const UNSCRIPTED_CHAT = `My replies in this demo are pre-written, so I can't answer that one properly. Try a lesson from the Learn tab or a region on the map, or create a free account to chat with the real Ming.`;

const TONES = [
  `Mandarin has four tones, and they change the meaning. Take the syllable **ma**:

妈 (mā), first tone: high and flat, like holding a note. [TONE:妈|mā|1|mom]
麻 (má), second tone: rises like a surprised "huh?" [TONE:麻|má|2|numb, tingly]
马 (mǎ), third tone: dips low, then comes back up. [TONE:马|mǎ|3|horse]
骂 (mà), fourth tone: drops sharply, like a command. [TONE:骂|mà|4|to scold]

Say all four out loud: mā, má, mǎ, mà. Then try this: how do you write "horse" in pinyin? Tone numbers are fine, like ma1.`,
  `Horse is **mǎ** (ma3), third tone: 马. Let your voice dip low before it comes back up. That dip is what makes it a horse and not a mom.

Here's a word you'll use every day: 你好 (nǐ hǎo), hello. Both syllables are third tone, and when two third tones meet, the first one rises, so it comes out as **ní hǎo**. [TONE:你好|nǐ hǎo|33|hello]

Say 你好 out loud a few times, then type it in pinyin.`,
];

export const LESSON_REPLIES = {
  tones: TONES,
  greetings: [
    `Three words will cover most of your day.

你好 (nǐ hǎo) means hello. [TONE:你好|nǐ hǎo|33|hello]
谢谢 (xièxie) means thank you. The second 谢 is short and light. [TONE:谢谢|xièxie|45|thank you]
再见 (zàijiàn) means goodbye. Both syllables fall. [TONE:再见|zàijiàn|44|goodbye]

Picture this: a shopkeeper hands you your change. What do you say? Answer in pinyin.`,
    `That's the moment for **谢谢 (xièxie)**: a quick fall, then a light second syllable.

If someone thanks you, the polite reply is 不客气 (bú kèqi), "you're welcome". 不 is normally fourth tone (bù), but before another fourth tone it rises to bú. [TONE:不客气|bú kèqi|245|you're welcome]

Now the shopkeeper says 谢谢 to you. How do you answer?`,
  ],
  numbers: [
    `Learn 1 to 10 and you can build every number up to 99.

一 (yī) 1 · 二 (èr) 2 · 三 (sān) 3 · 四 (sì) 4 · 五 (wǔ) 5
六 (liù) 6 · 七 (qī) 7 · 八 (bā) 8 · 九 (jiǔ) 9 · 十 (shí) 10

Bigger numbers are building blocks: 十二 (shí'èr) is "ten two", 12, and 二十 (èrshí) is "two ten", 20.

At a market, ask 多少钱？(duōshao qián?), "how much?" [TONE:多少钱|duōshao qián|152|how much?] Prices come in 块 (kuài), the everyday word for yuan. [TONE:块|kuài|4|yuan (money)]

Try it: how do you say 35 in pinyin?`,
    `35 is **三十五 (sānshíwǔ)**: three, ten, five. Every number up to 99 follows that pattern.

Now use it. You point at a bag of lychees and the seller says 三十五块 (sānshíwǔ kuài). That's a lot for lychees, so say 太贵了！(tài guì le!), "too expensive!" [TONE:太贵了|tài guì le|445|too expensive]

Your turn: she drops the price to 二十块. How much is that, and how do you accept? Hint: 好 (hǎo) means good, or okay. [TONE:好|hǎo|3|good, okay]`,
  ],
  hotel: [
    `Checking in comes down to a few words.

我有预订 (wǒ yǒu yùdìng) means "I have a reservation". [TONE:预订|yùdìng|44|reservation]
They'll ask for your 护照 (hùzhào), passport. [TONE:护照|hùzhào|44|passport]
Your 房间 (fángjiān) is your room. [TONE:房间|fángjiān|21|room]

To ask for anything, use 可以…吗？(kěyǐ… ma?), "can I…?" For example, 可以晚点退房吗？(kěyǐ wǎndiǎn tuìfáng ma?) asks for a late checkout. [TONE:可以|kěyǐ|33|can, may]

Try it: the receptionist greets you with 您好！Tell her you have a reservation, in pinyin.`,
    `**我有预订 (wǒ yǒu yùdìng)**: simple and polite. Like 你好, 我有 is two third tones in a row, so 我 rises a little: wó yǒu.

She'll take your passport and hand you a key card. Before you go up, ask for the wifi: WiFi密码是什么？(WiFi mìmǎ shì shénme?), "what's the wifi password?" [TONE:密码|mìmǎ|43|password]

Try asking for the wifi password yourself.`,
  ],
  transport: [
    `Getting around is mostly where you're going and how.

去 (qù) means "to go to": 我去机场 (wǒ qù jīchǎng) is "I'm going to the airport". [TONE:去|qù|4|to go] [TONE:机场|jīchǎng|13|airport]
地铁 (dìtiě) is the metro and 出租车 (chūzūchē) is a taxi. [TONE:地铁|dìtiě|43|metro] [TONE:出租车|chūzūchē|111|taxi]

In a taxi, show the driver an address and say 到这里 (dào zhèlǐ), "to here". [TONE:到这里|dào zhèlǐ|443|to here]

Try it: tell the driver you're going to the airport, in pinyin.`,
    `**我去机场 (wǒ qù jīchǎng)**. Drivers often check by repeating it: 机场，对吗？(jīchǎng, duì ma?), "the airport, right?" Just say 对 (duì), "right". [TONE:对|duì|4|right, correct]

On the metro, look for 换乘 (huànchéng), "transfer", on the signs when you need to change lines. [TONE:换乘|huànchéng|42|transfer (metro)]

Your turn: ask where the metro station is. Station is 站 (zhàn), and "where is" goes at the end: …在哪儿？(…zài nǎr?)`,
  ],
  "food-basics": [
    `Ordering is where Mandarin pays off fastest.

我要 (wǒ yào) means "I'd like", and 我要这个 (wǒ yào zhège), "I'd like this one", works with any menu you can point at. [TONE:我要|wǒ yào|34|I'd like] [TONE:这个|zhège|45|this one]
Ask for the 菜单 (càidān), the menu. [TONE:菜单|càidān|41|menu]
In Chengdu you'll want 不要辣 (bú yào là), "not spicy", or 微辣 (wēi là), "mildly spicy". [TONE:不要辣|bú yào là|244|not spicy] [TONE:微辣|wēi là|14|mildly spicy]

Try it: the waiter asks 您要什么？(nín yào shénme?), "what would you like?" Order this one, not spicy, in pinyin.`,
    `**我要这个，不要辣 (wǒ yào zhège, bú yào là)**. The waiter will probably ask 还要别的吗？(hái yào biéde ma?), "anything else?"

If you're done, say 就这些 (jiù zhèxiē), "that's all". [TONE:就这些|jiù zhèxiē|441|that's all] When you're ready to pay, wave and say 买单！(mǎidān!), "the bill, please!" [TONE:买单|mǎidān|31|the bill]

Try finishing your order: tell the waiter that's all.`,
  ],
};

export const STARTER_REPLIES = {
  tones: TONES,
  order: [
    `Let's do it. I'm your waiter. 欢迎光临！(huānyíng guānglín!) is what staff call out when you walk in: "welcome!" [TONE:欢迎光临|huānyíng guānglín|1212|welcome (in shops)]

Today we have 饺子 (jiǎozi), dumplings, and 面条 (miàntiáo), noodles. [TONE:饺子|jiǎozi|35|dumplings] [TONE:面条|miàntiáo|42|noodles]

您要什么？(nín yào shénme?) What would you like? Start with 我要 (wǒ yào), "I'd like", and answer in pinyin.`,
    `好的！(hǎo de!) "Sure!" Coming right up. [TONE:好的|hǎo de|35|sure, okay]

A real waiter would ask next: 喝什么？(hē shénme?), "anything to drink?" Tea is 茶 (chá) and water is 水 (shuǐ). [TONE:茶|chá|2|tea] [TONE:水|shuǐ|3|water]

What will you drink? Answer with 我要…`,
  ],
  intro: [
    `Let's build it one sentence at a time, starting with your name.

我叫… (wǒ jiào…) means "my name is…", literally "I'm called…". [TONE:我叫|wǒ jiào|34|my name is]

So 我叫 Sam is "I'm Sam". Try it with your own name: wo3 jiao4, then your name.`,
    `认识你很高兴！(rènshi nǐ hěn gāoxìng!) "Nice to meet you!" [TONE:高兴|gāoxìng|14|happy, glad]

Next, where you're from: 我是…人 (wǒ shì… rén), literally "I am … person". 加拿大 (Jiānádà) is Canada, so 我是加拿大人 means "I'm Canadian". [TONE:人|rén|2|person]

Try saying where you're from. If you don't know your country in Mandarin, ask me: …用中文怎么说？(… yòng Zhōngwén zěnme shuō?), "how do you say … in Chinese?"`,
  ],
};

export const REGION_REPLIES = {
  beijing: `北京 (Běijīng) speech is the base of standard Mandarin, with one famous habit: an "r" on the end of words. 哪 (nǎ), "where", becomes 哪儿 (nǎr), and 一点 (yìdiǎn), "a little", becomes 一点儿 (yìdiǎnr). [TONE:哪儿|nǎr|3|where]

You have to try 北京烤鸭 (Běijīng kǎoyā), Peking duck. [TONE:烤鸭|kǎoyā|31|roast duck] And when a local helps you out, 劳驾 (láojià) is an old Beijing way to say "excuse me, thanks". [TONE:劳驾|láojià|24|excuse me]

Try it: ask where the duck restaurant is. Start with 烤鸭店 (kǎoyā diàn) and end with 在哪儿？(zài nǎr?)`,
  shanghai: `上海 (Shànghǎi) Mandarin is softer and quicker, and older locals mix in Shanghainese, a different language altogether. Don't worry: 你好 works everywhere.

The must-eat is 小笼包 (xiǎolóngbāo), soup dumplings. [TONE:小笼包|xiǎolóngbāo|321|soup dumplings] Bite a small hole first, because the soup is hot! 小心 (xiǎoxīn) means "careful". [TONE:小心|xiǎoxīn|31|careful]

Try it: order one basket of soup dumplings. One basket is 一笼 (yì lóng). Answer in pinyin.`,
  chengdu: `成都 (Chéngdū) runs on Sichuan Mandarin: flatter tones and a relaxed rhythm. Locals often mix up n and l, so 牛奶 (niúnǎi), milk, can sound like "liúlǎi".

Everyone's favourite word is 巴适 (bāshì), Sichuan slang for "great, comfy". [TONE:巴适|bāshì|14|great (Sichuan slang)] You can't skip 火锅 (huǒguō), hotpot [TONE:火锅|huǒguō|31|hotpot], and unless you're brave, ask for 微辣 (wēi là), mildly spicy. [TONE:微辣|wēi là|14|mildly spicy]

Try it: tell the waiter you want hotpot, mildly spicy. Start with 我要 (wǒ yào).`,
  guangzhou: `广州 (Guǎngzhōu) is Cantonese country. Many locals switch between Cantonese and Mandarin mid-sentence, and their Mandarin tones sound flatter.

Food here means 早茶 (zǎochá), "morning tea": dim sum with endless pots of tea. [TONE:早茶|zǎochá|32|morning tea, dim sum] Order a few plates of 点心 (diǎnxīn), dim sum [TONE:点心|diǎnxīn|31|dim sum], and try 肠粉 (chángfěn), silky rice rolls. [TONE:肠粉|chángfěn|23|rice noodle rolls]

Try it: ask the server for one plate of rice rolls. One plate is 一份 (yí fèn).`,
  xian: `西安 (Xī'ān) speech is northwestern: stronger consonants, and slower, more deliberate words.

It's the old capital and home of the 兵马俑 (Bīngmǎyǒng), the Terracotta Warriors. [TONE:兵马俑|Bīngmǎyǒng|133|Terracotta Warriors] Afterwards, head to the Muslim Quarter for 肉夹馍 (ròujiāmó), a Chinese burger [TONE:肉夹馍|ròujiāmó|412|Chinese burger], and 凉皮 (liángpí), cold noodles. [TONE:凉皮|liángpí|22|cold noodles]

Try it: order two Chinese burgers. Two of something is 两个 (liǎng ge).`,
  harbin: `哈尔滨 (Hā'ěrbīn) speaks Northeastern Mandarin: loud, fast and full of r sounds. Other Chinese find it hilarious, in the best way.

Winters are brutal, so you'll need 冷 (lěng), cold. [TONE:冷|lěng|3|cold] 太冷了！(tài lěng le!) means "it's so cold!" Locals say 贼 (zéi) for "very", so 贼好吃 (zéi hǎochī) is "super tasty". [TONE:贼|zéi|2|very (slang)] Try it on 锅包肉 (guōbāoròu), crispy sweet and sour pork. [TONE:锅包肉|guōbāoròu|114|sweet and sour pork]

Try it: say the pork is super tasty, Harbin style.`,
  taipei: `台北 (Táiběi) Mandarin is gentler, and signs use Traditional characters, so you'll often see it written 臺北.

Night markets are the heart of the city: 夜市 (yèshì). [TONE:夜市|yèshì|44|night market] Bubble tea was invented here: 珍珠奶茶 (zhēnzhū nǎichá). [TONE:珍珠奶茶|zhēnzhū nǎichá|1132|bubble tea] And when something is amazing, say 厲害 (lìhài), "awesome!" [TONE:厲害|lìhài|44|awesome]

Try it: order a bubble tea with less sugar. Less sugar is 少糖 (shǎo táng).`,
  vancouver: `温哥华 (Wēngēhuá) has one of the biggest Chinese communities outside Asia, much of it in Richmond. Older generations often speak Cantonese and younger ones Mandarin, and many mix in English: 我们去 mall 吧 (wǒmen qù mall ba) is completely normal.

Family dinners mean 海鲜 (hǎixiān), seafood [TONE:海鲜|hǎixiān|31|seafood], and weekends mean 点心 (diǎnxīn) at a busy dim sum hall. [TONE:点心|diǎnxīn|31|dim sum]

Try it: tell your aunt the seafood is delicious. Delicious is 好吃 (hǎochī).`,
  singapore: `新加坡 (Xīnjiāpō) Mandarin is called 华语 (Huáyǔ), not 普通话 (Pǔtōnghuà). It has its own rhythm, borrows from English, Malay and Hokkien, and puts 啦 (la) on the end of everything.

Lunch is at a hawker centre: try 海南鸡饭 (Hǎinán jīfàn), chicken rice. [TONE:海南鸡饭|Hǎinán jīfàn|3214|chicken rice] Taking it away? Say 打包 (dǎbāo). [TONE:打包|dǎbāo|31|takeaway]

Try it: order one chicken rice to take away.`,
};
