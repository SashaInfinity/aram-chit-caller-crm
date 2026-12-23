"""Generate the demo call audio offline with Kokoro (Apache-2.0) + eSpeak NG phonemes.

Every voice is synthetic. No real person was recorded. Usage:
  python tools/make_audio.py <kokoro-v1.0.onnx> <voices-v1.0.bin> [script-id ...]
Writes public/audio/<id>.mp3 and src/data/audio/<id>.json (line timings + waveform peaks).
"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
from phonemizer.backend import EspeakBackend

ROOT = Path(__file__).resolve().parent.parent
SR = 24000
scripts = json.loads((ROOT / "src/data/scripts.json").read_text("utf-8"))
k = Kokoro(sys.argv[1], sys.argv[2])
ids = sys.argv[3:] or list(scripts)
VOCAB = set(k.tokenizer.vocab)
back = {}

def phon(text, lang):
    if lang not in back:
        back[lang] = EspeakBackend(lang, preserve_punctuation=True, with_stress=True, language_switch="remove-flags")
    p = back[lang].phonemize([text], strip=True)[0]
    # Kokoro has no symbol for a few Tamil sounds: fold them to the closest one it knows.
    for a, b in {"ʉ": "u", "ɭ": "l", "n̪": "n", "t̪": "t", "d̪": "d"}.items():
        p = p.replace(a, b)
    return "".join(c for c in p if c in VOCAB)

out_meta = ROOT / "src/data/audio"; out_meta.mkdir(parents=True, exist_ok=True)
for sid in ids:
    s = scripts[sid]; chunks = []; t = 0.0; times = []
    for who, text, _ in s["lines"]:
        ta = bool(re.search(r"[\u0b80-\u0bff]", text))
        voice = s["agentVoice"] if who == "a" else s["callerVoice"]
        a, sr = k.create(phon(text, "ta" if ta else "en-us"), voice=voice, speed=0.92 if ta else 1.0, is_phonemes=True, trim=True)
        assert sr == SR
        a = a / max(1e-6, np.abs(a).max()) * 0.8
        times.append([round(t, 2), round(t + len(a) / SR, 2)])
        gap = np.zeros(int(SR * 0.42), dtype=np.float32)
        chunks += [a, gap]; t += (len(a) + len(gap)) / SR
    y = np.concatenate(chunks)
    n = 180; seg = np.array_split(np.abs(y), n)
    peaks = [round(float(np.sqrt((x ** 2).mean())), 3) for x in seg]
    m = max(peaks); peaks = [round(p / m, 2) for p in peaks]
    wav = ROOT / "tools/.cache" / f"{sid}.wav"; wav.parent.mkdir(exist_ok=True); sf.write(wav, y, SR)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "40k",
                    "-metadata", "title=Synthetic demo call " + sid, "-metadata", "comment=Computer-generated voices. Not a real recording.",
                    str(ROOT / f"public/audio/{sid}.mp3")], check=True)
    (out_meta / f"{sid}.json").write_text(json.dumps({"duration": round(len(y) / SR, 2), "times": times, "peaks": peaks}))
    print(sid, round(len(y) / SR, 1), "s", flush=True)
