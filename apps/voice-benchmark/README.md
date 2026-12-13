# Voice benchmark (Task 90, phase 0)

Picks the models for the live conversation by measurement, not by brand. Everything goes through
OpenRouter with the usual `OPENROUTER_API_KEY` from `.env`. No request is made until you run it.

Four checks, each optional:

| Flag | Check | What decides |
|---|---|---|
| `--tts model@voice,...` | The tutor's voice on 3 lines × 11 languages, plus Russian and Ukrainian homographs (за́мок/замо́к, му́ка/мука́, а́тлас/атла́с) with and without stress marks | Blind ratings in `listen.html`, latency, price |
| `--stt model,...` | 17 learner sentences with real mistakes, read aloud by `--speaker` (or the first `--tts` voice), then transcribed | **Tidied** must be 0: a transcriber that writes "I went" for "I go" hides the mistake |
| `--repair model,...` | Every transcript of the STT check, read once more by the conversation's second look | **Erased** must be 0: a mistake the transcriber kept and the repair corrected away |
| `--turn model,...` | 40 utterances, finished or stopped mid-thought, through the same rule + model check production will use | **Cut-offs** must be 0: answering while the learner is still thinking |

```bash
pnpm voice:benchmark -- \
  --tts elevenlabs/eleven-v4-turbo@<voice>,google/gemini-3.1-flash-tts-preview@<voice>,x-ai/grok-voice-tts-1.0@eve \
  --tts-price elevenlabs/eleven-v4-turbo=40 \
  --stt openai/whisper-large-v3 --stt-prompt \
  --repair google/gemini-3.1-flash-lite \
  --turn google/gemini-3.1-flash-lite
```

- `--stt-prompt` runs each transcriber a second time with a "keep the learner's mistakes" hint.
- `--langs ru,uk` limits every check to those languages.
- `--tts-price model=usd` is the price per million characters from the model's OpenRouter page;
  the report turns it into the cost of a 10-minute conversation.

Results land in `voice-benchmark-out/<timestamp>/` (git-ignored): `report.md`, `report.json`,
`listen.html` and the audio files. Open `listen.html` in a browser, rate every variant from 1 to 5
and tick stress errors, then press "Показать модели и итоги" for the averages per voice and language.
Rate before you reveal: the labels A/B/C are shuffled per line so a voice cannot be recognised by position.

Limits: the STT check uses synthetic speech, which is cleaner than a learner's accent, so it
measures whether a transcriber *corrects* mistakes, not how well it hears accents. The end-of-turn
check sees text only, not intonation.
