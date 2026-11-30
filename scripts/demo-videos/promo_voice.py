"""
Makes one WAV per narration line with the Windows speech engine (offline, nothing installed).

    python scripts/demo-videos/promo_voice.py
"""

import json
import pathlib
import subprocess
import wave

from promo_script import SCENES

ROOT = pathlib.Path(__file__).resolve().parents[3]
VOICE_DIR = ROOT / "New Demo Videos" / ".promo-voice"
VOICE = "Microsoft Zira Desktop"


def speak(text: str, path: pathlib.Path):
    ps = (
        "Add-Type -AssemblyName System.Speech;"
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;"
        f"$s.SelectVoice('{VOICE}');"
        "$s.Rate = -1;"
        "$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(24000, "
        "[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono);"
        f"$s.SetOutputToWaveFile('{path}', $f);"
        "$s.Speak([Console]::In.ReadToEnd());"
        "$s.Dispose();"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], input=text, text=True, check=True)


def main():
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    lengths = {}
    for key, _caption, text in SCENES:
        path = VOICE_DIR / f"{key}.wav"
        speak(text, path)
        with wave.open(str(path)) as w:
            lengths[key] = round(w.getnframes() / w.getframerate(), 2)
        print(f"{key}: {lengths[key]}s")
    (VOICE_DIR / "lengths.json").write_text(json.dumps(lengths, indent=2))
    print("total", round(sum(lengths.values()), 1), "s")


if __name__ == "__main__":
    main()
