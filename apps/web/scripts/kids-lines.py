"""Records kids mode, all of it in the monster's voice (owner, 2026-12-25: one voice, nothing to choose): what it says in the
child's own language (src/lib/kids-lines.ts) into public/kids/audio/<lang>, and the English to learn (kidsClips in
src/lib/kids-content.ts) into public/kids/audio, asked for as `words`.

A calm human voice: Fish Audio S3 Pro (through OpenRouter) copies it from `kids-voice/<lang>.mp3`. Those samples were made by
the model itself, so they are nobody's own voice; the owner picked the Russian one, and the others were taken close to it
in pitch. One sample for all languages gave Czech and Kazakh a Russian accent. A sample says the language's first four
lines (`SAMPLE`): after changing one of those, keep its old words for the sample. Only missing clips are made: delete a file to record it again. Each take is read back by Whisper on this computer, and the closest of a few is kept; its score is printed.
All languages together cost a few cents.

  pip install sherpa-onnx soundfile        # and ffmpeg
  # unpack into a folder, from github.com/k2-fsa/sherpa-onnx/releases (asr-models): sherpa-onnx-whisper-medium
  op run --env-file=.env -- python apps/web/scripts/kids-lines.py <folder> [lang ... | words]
"""

import base64
import difflib
import json
import os
import re
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock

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
# A little slower than it speaks, for a child of four. The pitch is left alone: raised, it sounded like a shouting robot.
# The English words are louder than the lines around them, since they are what is to be learned.
TONE = "atempo=0.92,loudnorm=I=-21:TP=-3"
WORDS = "words"
WORDS_TONE = "atempo=0.92,loudnorm=I=-19:TP=-1.5"
# Whisper writes numbers as digits, and some right words as others that sound the same.
HEARD = dict(zip("1 2 3 4 5 6 7 8 9 10".split(), "one two three four five six seven eight nine ten".split())) | {
    "b": "bee", "you": "u", "why": "y", "pair": "pear", "son": "sun", "be": "bee", "i": "eye", "blew": "blue", "flour": "flower", "wail": "whale", "bare": "bear", "read": "red",
}
AT_ONCE = 6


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
        num_threads=4,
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


def write(sound: bytes, file: Path, tone: str) -> None:
    encode = ["-map_metadata", "-1", "-af", tone, "-ar", "24000", "-ac", "1", "-b:a", "48k", str(file)]
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "pipe:0", *encode], input=sound, check=True)


def plain(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.lower().replace("ё", "е"))


def words() -> dict[str, str]:
    show = f"import({json.dumps((WEB / 'src/lib/kids-content.ts').as_uri())}).then((m) => console.log(JSON.stringify(m.kidsClips())))"
    return {clip["id"]: clip["text"] for clip in json.loads(subprocess.check_output(["node", "-e", show], text=True))}


def same(text: str, said: str) -> float:
    text, said = plain(text), plain(said)
    if HEARD.get(said, said) == HEARD.get(text, text):
        return 1.0
    return difflib.SequenceMatcher(None, text, said).ratio()


def record(lang: str, lines_of: dict[str, dict[str, str]]) -> None:
    learned = lang == WORDS
    speech, folder, tone = ("en", OUT, WORDS_TONE) if learned else (lang, OUT / lang, TONE)
    wanted = words() if learned else lines_of[lang]
    todo = {name: text for name, text in wanted.items() if not (folder / f"{name}.mp3").exists()}
    if not todo:
        return
    folder.mkdir(parents=True, exist_ok=True)
    hear, one = listener(speech), Lock()
    sample = " ".join(lines_of[speech][name] for name in SAMPLE)

    def make(name: str, text: str) -> None:
        # A word alone is said as a whole sentence, or it ends in the air.
        spoken = text if text[-1] in ".!?…" else f"{text[0].upper()}{text[1:]}."
        file, take = folder / f"{name}.mp3", folder / f".{name}.take.mp3"
        best = -1.0
        heard = ""
        for _ in range(TAKES):
            write(speak(spoken, speech, sample), take, tone)
            with one:
                said = hear(take)
            score = same(text, said)
            if score > best:
                best, heard = score, said
                take.replace(file)
            if best >= GOOD:
                break
        take.unlink(missing_ok=True)
        print(f"{best:.2f} {lang}/{name}: {text} | heard: {heard.strip()}", flush=True)

    with ThreadPoolExecutor(AT_ONCE) as pool:
        list(pool.map(make, todo, todo.values()))


def main() -> None:
    lines_of = lines()
    for lang in sys.argv[2:] or [WORDS, *lines_of]:
        record(lang, lines_of)


main()
