"""Records what the monster says in the child's own language (src/lib/kids-lines.ts) into public/kids/audio/<lang>.

Runs on this computer with open models, so it needs no key: Supertonic 3 (MIT) for every language it knows, Piper's
"issai" voice (CC-BY-4.0, https://github.com/IS2AI/Kazakh_TTS) for Kazakh. Only missing clips are made: delete a file to
record it again. Each take is read back by Whisper, and the closest of a few is kept; its score is printed.

  pip install sherpa-onnx piper-tts soundfile        # and ffmpeg
  # unpack into one folder, from github.com/k2-fsa/sherpa-onnx/releases (tts-models, asr-models):
  #   sherpa-onnx-supertonic-3-tts-int8-2026-05-11, vits-piper-kk_KZ-issai-high, sherpa-onnx-whisper-medium
  python apps/web/scripts/kids-lines.py <folder> [lang ...]
"""

import difflib
import io
import json
import re
import subprocess
import sys
from pathlib import Path

import sherpa_onnx
import soundfile

WEB = Path(__file__).resolve().parent.parent
OUT = WEB / "public/kids/audio"
MODELS = Path(sys.argv[1])
TAKES = 5
GOOD = 0.9
SPEAKER = 3
KAZAKH_SPEAKER = 0
# A grown-up's voice sped up and slowed back down: a little higher, like a small monster. At 1.32 it was shrill: the owner
# heard it as shouting and could not make out what it meant.
HIGHER = 1.14
# Slower than the model's own pace, for a child of four.
SPEED = 0.82
# Its reader speaks fast, and the more it is raised the less clear it gets.
KAZAKH_HIGHER = 1.1
KAZAKH_SLOWER = 1.5
# Softer than the English words (-19 in kids-audio.ts): those are what is to be learned.
EVEN = "loudnorm=I=-22:TP=-3"


def lines() -> dict[str, dict[str, str]]:
    show = f"import({json.dumps((WEB / 'src/lib/kids-lines.ts').as_uri())}).then((m) => console.log(JSON.stringify(m.KIDS_LINES)))"
    return json.loads(subprocess.check_output(["node", "-e", show], text=True))


def supertonic():
    folder = MODELS / "sherpa-onnx-supertonic-3-tts-int8-2026-05-11"
    parts = ("duration_predictor", "text_encoder", "vector_estimator", "vocoder")
    model = sherpa_onnx.OfflineTtsSupertonicModelConfig(
        **{part: str(folder / f"{part}.int8.onnx") for part in parts},
        tts_json=str(folder / "tts.json"),
        unicode_indexer=str(folder / "unicode_indexer.bin"),
        voice_style=str(folder / "voice.bin"),
    )
    tts = sherpa_onnx.OfflineTts(
        sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(supertonic=model, num_threads=2))
    )

    def speak(text: str, lang: str):
        how = sherpa_onnx.GenerationConfig()
        how.sid, how.num_steps, how.speed, how.extra = SPEAKER, 16, SPEED, {"lang": lang}
        sound = tts.generate(text, how)
        return sound.samples, sound.sample_rate

    return speak


def kazakh():
    import numpy
    from piper import PiperVoice, SynthesisConfig

    voice = PiperVoice.load(MODELS / "vits-piper-kk_KZ-issai-high/kk_KZ-issai-high.onnx")

    def speak(text: str, _lang: str):
        chunks = list(voice.synthesize(text, SynthesisConfig(speaker_id=KAZAKH_SPEAKER, length_scale=KAZAKH_SLOWER)))
        return numpy.concatenate([chunk.audio_float_array for chunk in chunks]), chunks[0].sample_rate

    return speak


def listener(lang: str):
    folder = MODELS / "sherpa-onnx-whisper-medium"
    whisper = sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=str(folder / "medium-encoder.int8.onnx"),
        decoder=str(folder / "medium-decoder.int8.onnx"),
        tokens=str(folder / "medium-tokens.txt"),
        language=lang,
        num_threads=2,
    )

    def hear(file: Path) -> str:
        samples, rate = soundfile.read(file, dtype="float32")
        stream = whisper.create_stream()
        # Kazakh takes more tokens a second than the limit allows: without this the end was never heard.
        stream.set_option("max_tokens_per_second", "40")
        stream.accept_waveform(rate, samples)
        whisper.decode_stream(stream)
        return stream.result.text

    return hear


def write(samples, rate: int, higher: float, file: Path) -> None:
    raw = io.BytesIO()
    soundfile.write(raw, samples, rate, format="WAV")
    tone = f"asetrate={round(rate * higher)},aresample={rate},atempo={1 / higher:.4f},{EVEN}"
    encode = ["-af", tone, "-ar", "24000", "-ac", "1", "-b:a", "48k", str(file)]
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "pipe:0", *encode], input=raw.getvalue(), check=True)


def plain(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.lower().replace("ё", "е"))


def main() -> None:
    wanted = lines()
    for lang in sys.argv[2:] or wanted:
        todo = {name: text for name, text in wanted[lang].items() if not (OUT / lang / f"{name}.mp3").exists()}
        if not todo:
            continue
        (OUT / lang).mkdir(parents=True, exist_ok=True)
        speak, higher = (kazakh(), KAZAKH_HIGHER) if lang == "kk" else (supertonic(), HIGHER)
        hear = listener(lang)
        for name, text in todo.items():
            file, take = OUT / lang / f"{name}.mp3", OUT / lang / f".{name}.take.mp3"
            best = -1.0
            heard = ""
            for _ in range(TAKES):
                write(*speak(text, lang), higher, take)
                said = hear(take)
                score = difflib.SequenceMatcher(None, plain(text), plain(said)).ratio()
                if score > best:
                    best, heard = score, said
                    take.replace(file)
                if best >= GOOD:
                    break
            take.unlink(missing_ok=True)
            print(f"{best:.2f} {lang}/{name}: {text} | heard: {heard.strip()}", flush=True)


main()
