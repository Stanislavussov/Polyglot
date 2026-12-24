"""Records what the monster says in the child's own language (src/lib/kids-lines.ts) into public/kids/audio/<lang>.

A calm human voice: Fish Audio S3 Pro (through OpenRouter) copies it from `kids-voice/<lang>.mp3`. Those samples were made by
the model itself, so they are nobody's own voice; the owner picked the Russian one, and the others were taken close to it
in pitch. One sample for all languages gave Czech and Kazakh a Russian accent. A sample says the language's first four
lines (`SAMPLE`): after changing one of those, keep its old words for the sample. Only missing clips are made: delete a file to record it again. Each take is read back by Whisper on this computer, and the closest of a few is kept; its score is printed.
All languages together cost a few cents.

  pip install sherpa-onnx soundfile        # and ffmpeg
  # unpack into a folder, from github.com/k2-fsa/sherpa-onnx/releases (asr-models): sherpa-onnx-whisper-medium
  op run --env-file=.env -- python apps/web/scripts/kids-lines.py <folder> [lang ...]
"""

import base64
import difflib
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

import sherpa_onnx
import soundfile

WEB = Path(__file__).resolve().parent.parent
OUT = WEB / "public/kids/audio"
MODELS = Path(sys.argv[1])
KEY = os.environ["OPENROUTER_API_KEY"]
MODEL = "fish-audio/s3-pro"
TAKES = 5
GOOD = 0.95
SAMPLE = ("lets-play", "meet", "find", "build")
# A little slower than it speaks, for a child of four, and softer than the English words (-19 in kids-audio.ts): those are
# what is to be learned. The pitch is left alone: raised, it sounded like a shouting robot.
TONE = "atempo=0.92,loudnorm=I=-21:TP=-3"


def lines() -> dict[str, dict[str, str]]:
    show = f"import({json.dumps((WEB / 'src/lib/kids-lines.ts').as_uri())}).then((m) => console.log(JSON.stringify(m.KIDS_LINES)))"
    return json.loads(subprocess.check_output(["node", "-e", show], text=True))


def speak(text: str, lang: str, sample: str) -> bytes:
    voice = base64.b64encode((WEB / f"scripts/kids-voice/{lang}.mp3").read_bytes()).decode()
    body = {
        "model": MODEL,
        "input": text,
        "response_format": "mp3",
        "input_references": [
            {"type": "input_audio", "input_audio": {"data": f"data:audio/mpeg;base64,{voice}"}},
            {"type": "text", "text": sample},
        ],
    }
    headers = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
    request = urllib.request.Request("https://openrouter.ai/api/v1/audio/speech", json.dumps(body).encode(), headers)
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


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


def write(sound: bytes, file: Path) -> None:
    encode = ["-map_metadata", "-1", "-af", TONE, "-ar", "24000", "-ac", "1", "-b:a", "48k", str(file)]
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "pipe:0", *encode], input=sound, check=True)


def plain(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.lower().replace("ё", "е"))


def main() -> None:
    wanted = lines()
    for lang in sys.argv[2:] or wanted:
        todo = {name: text for name, text in wanted[lang].items() if not (OUT / lang / f"{name}.mp3").exists()}
        if not todo:
            continue
        (OUT / lang).mkdir(parents=True, exist_ok=True)
        hear = listener(lang)
        sample = " ".join(wanted[lang][name] for name in SAMPLE)
        for name, text in todo.items():
            file, take = OUT / lang / f"{name}.mp3", OUT / lang / f".{name}.take.mp3"
            best = -1.0
            heard = ""
            for _ in range(TAKES):
                write(speak(text, lang, sample), take)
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
