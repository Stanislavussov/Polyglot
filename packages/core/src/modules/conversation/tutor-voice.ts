import type { ConversationConfig } from "../../ports/settings.port.js";

/** The speech model and voice a tutor speaks with, for a language and the learner's pick. */
export function tutorVoice(
  config: ConversationConfig,
  lang: string,
  picked: string,
): { modelId: string; voice: string } {
  const forLang = config.ttsByLang[lang];
  if (forLang) return forLang;
  // A call opened before the voice list changed still names the old voice, which the new model rejects.
  const voice = config.voices.includes(picked) ? picked : (config.voices[0] ?? picked);
  return { modelId: config.ttsModelId, voice };
}

/** One line per learning language, said by each voice so a learner can hear it before choosing. */
export const VOICE_SAMPLE_TEXT: Readonly<Record<string, string>> = {
  en: "Hi! I'm your conversation partner. What shall we talk about today?",
  ru: "Привет! Я твой собеседник. О чём поговорим сегодня?",
  uk: "Привіт! Я твій співрозмовник. Про що поговоримо сьогодні?",
  de: "Hallo! Ich bin dein Gesprächspartner. Worüber wollen wir heute sprechen?",
  fr: "Bonjour ! Je suis ton partenaire de conversation. De quoi parlons-nous aujourd'hui ?",
  es: "¡Hola! Soy tu compañero de conversación. ¿De qué hablamos hoy?",
  it: "Ciao! Sono il tuo compagno di conversazione. Di cosa parliamo oggi?",
  pt: "Olá! Sou o teu parceiro de conversa. Sobre o que falamos hoje?",
  pl: "Cześć! Jestem twoim rozmówcą. O czym dziś porozmawiamo?",
  cs: "Ahoj! Jsem tvůj partner na konverzaci. O čem si dnes popovídáme?",
  kk: "Сәлем! Мен сенің әңгімелесушіңмін. Бүгін не туралы сөйлесеміз?",
};
