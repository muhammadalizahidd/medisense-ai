"""
Version 2 voice for the product tour: a neural voice (edge-tts, online), cleaned and levelled
with ffmpeg, plus subtitle cues timed from the voice's own word boundaries.

    pip install edge-tts
    python scripts/demo-videos/promo_voice_v2.py

Writes one WAV per scene, lengths.json and cues.json to "New Demo Videos/.promo-voice-v2".
"""

import asyncio
import json
import pathlib
import re
import subprocess

import edge_tts

from promo_script import SCENES

ROOT = pathlib.Path(__file__).resolve().parents[3]
VOICE_DIR = ROOT / "New Demo Videos" / ".promo-voice-v2"
VOICE = "en-AU-NatashaNeural"
RATE = "-4%"
FFMPEG = pathlib.Path.home() / "AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe"
RATE_HZ = 48000

# The v1 script spells letters out for the old engine; a neural voice reads these as written.
PLAIN = [("A.I.", "AI"), ("M.R.N.", "MRN"), ("P.D.F.", "PDF"), ("S.M.S.", "SMS"),
         ("forty eight hours", "48 hours")]


def plain(text: str) -> str:
    for a, b in PLAIN:
        text = text.replace(a, b)
    return text


def cues_from(words: list[tuple[float, float, str]], text: str):
    """Subtitle lines from the voice's word timings: broken after punctuation, about 4-11 words,
    each word kept with its own time so the line can light up as it is spoken."""
    tokens = text.split()
    norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())
    # Pair each spoken word with the written token (which keeps its punctuation and capitals).
    paired, j = [], 0
    for at, dur, said in words:
        token = said
        while j < len(tokens):
            cand = tokens[j]
            j += 1
            if norm(cand).startswith(norm(said)[:3]) or not norm(said):
                token = cand
                break
        paired.append((at, dur, token))
    cues, line = [], []
    for i, (at, dur, word) in enumerate(paired):
        line.append({"t": round(at, 3), "w": word, "e": round(at + dur, 3)})
        last = i == len(paired) - 1
        brk = (bool(re.search(r"[.?!]$", word)) and len(line) >= 2) or (
            bool(re.search(r"[,:;]$", word)) and len(line) >= 4)
        if brk or len(line) >= 12 or last:
            cues.append({"start": line[0]["t"], "end": line[-1]["e"], "text": " ".join(x["w"] for x in line),
                         "words": [{"t": x["t"], "w": x["w"]} for x in line]})
            line = []
    # A tail of one to three words joins the line before it, so nothing is left hanging.
    merged = []
    for c in cues:
        if merged and len(c["words"]) <= 3 and len(merged[-1]["words"]) + len(c["words"]) <= 15                 and not re.search(r"[.?!]$", merged[-1]["text"]):
            m = merged[-1]
            m["words"] += c["words"]
            m["text"] += " " + c["text"]
            m["end"] = c["end"]
        else:
            merged.append(c)
    return merged


async def speak(key: str, text: str):
    mp3 = VOICE_DIR / f"{key}.mp3"
    words: list[tuple[float, float, str]] = []
    com = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    with open(mp3, "wb") as f:
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append((chunk["offset"] / 1e7, chunk["duration"] / 1e7, chunk["text"]))
    wav = VOICE_DIR / f"{key}.wav"
    # Clean and level: cut rumble, soften harsh highs, gentle compression, broadcast loudness.
    subprocess.run([str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-i", str(mp3),
                    "-af", "highpass=f=70,lowpass=f=15000,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120,"
                           "loudnorm=I=-16:TP=-1.5:LRA=7",
                    "-ar", str(RATE_HZ), "-ac", "1", "-sample_fmt", "s16", str(wav)], check=True)
    mp3.unlink()
    return words


async def main():
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    lengths, cues = {}, {}
    for key, _caption, text in SCENES:
        text = plain(text)
        words = await speak(key, text)
        import wave
        with wave.open(str(VOICE_DIR / f"{key}.wav")) as w:
            lengths[key] = round(w.getnframes() / w.getframerate(), 2)
        cues[key] = cues_from(words, text)
        print(f"{key}: {lengths[key]}s, {len(cues[key])} subtitles", flush=True)
    (VOICE_DIR / "lengths.json").write_text(json.dumps(lengths, indent=2))
    (VOICE_DIR / "cues.json").write_text(json.dumps(cues, indent=2))
    print("total", round(sum(lengths.values()), 1), "s")


if __name__ == "__main__":
    asyncio.run(main())
