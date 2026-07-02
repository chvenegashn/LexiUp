/** Datasets extraídos 1:1 del vanilla (scripts/extract-data.mjs). */
import type { ChatScenario, GramCard, IrregVerb, Meta, Verb, VocabEntry, VocabLevel, WorkPhrase } from "../lib/types";

import verbsJson from "./verbs.json";
import verbsCoreJson from "./verbs_core.json";
import verbsTechJson from "./verbs_tech.json";
import irregularVerbsJson from "./irregular_verbs.json";
import vocabLevelsJson from "./vocab_levels.json";
import levelMetaJson from "./level_meta.json";
import topicMetaJson from "./topic_meta.json";
import topicsJson from "./topics.json";
import wpCatsJson from "./wp_cats.json";
import workPhrasesJson from "./work_phrases.json";
import gramCardsJson from "./gram_cards.json";
import chatScnsJson from "./chat_scns.json";
import wordEmojiJson from "./word_emoji.json";
import concreteVerbsJson from "./concrete_verbs.json";
import obSlidesJson from "./ob_slides.json";
import genDescJson from "./gen_desc.json";
import wpGenDescJson from "./wp_gen_desc.json";
import doubleJson from "./double.json";
import excJson from "./exc.json";

export const VERBS = verbsJson as Verb[];
export const VERBS_CORE = verbsCoreJson as Verb[];
export const VERBS_TECH = verbsTechJson as Verb[];
export const IRREGULAR_VERBS = irregularVerbsJson as IrregVerb[];
export const VOCAB_LEVELS = vocabLevelsJson as Record<VocabLevel, VocabEntry[]>;
export const LEVEL_META = levelMetaJson as Record<VocabLevel, { name: string; sub: string; ico: string }>;
export const TOPIC_META = topicMetaJson as Meta[];
export const TOPICS = topicsJson as Record<string, VocabEntry[]>;
export const WP_CATS = wpCatsJson as Meta[];
export const WORK_PHRASES = workPhrasesJson as WorkPhrase[];
export const GRAM_CARDS = gramCardsJson as GramCard[];
export const CHAT_SCNS = chatScnsJson as ChatScenario[];
export const WORD_EMOJI = wordEmojiJson as Record<string, string>;
export const CONCRETE_VERBS = concreteVerbsJson as Record<string, string>;
export const OB_SLIDES = obSlidesJson as { ico: string; t: string; d: string }[];
export const GEN_DESC = genDescJson as Record<VocabLevel, string>;
export const WP_GEN_DESC = wpGenDescJson as Record<string, string>;
export const DOUBLE = new Set(doubleJson as string[]);
export const EXC = excJson as Record<string, "id" | "t" | "d">;

export const LEVEL_IDS = Object.keys(VOCAB_LEVELS) as VocabLevel[];

export function wordEmoji(word: string): string {
  return WORD_EMOJI[word] || CONCRETE_VERBS[word] || "";
}
