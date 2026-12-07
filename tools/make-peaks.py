#!/usr/bin/env python3
"""
Строит «волну» (waveform) и длительность для каждого трека (mp3, m4a, wav)
в папке audio/ и записывает их в js/peaks.js. Нужен только macOS
(утилита afconvert встроена).

Запуск из папки сайта:
    python3 tools/make-peaks.py

Запускайте каждый раз, когда добавляете новый трек в audio/.

Для трека, который играет с чужого сайта (например, Pentagramon),
волну можно посчитать по локальной копии файла:
    python3 tools/make-peaks.py --remote https://сайт/трек.mp3 путь/к/копии.mp3
Такие волны сохраняются и не стираются при следующих запусках.
"""
import json
import os
import struct
import subprocess
import sys
import tempfile
import wave

BINS = 180          # сколько столбиков в волне
RATE = 8000         # частота для анализа (точность не важна)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "audio")
OUT = os.path.join(ROOT, "js", "peaks.js")


def peaks_for(path):
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = os.path.join(tmp, "a.wav")
        subprocess.run(
            ["afconvert", "-f", "WAVE", "-d", f"LEI16@{RATE}", "-c", "1", path, wav_path],
            check=True, capture_output=True,
        )
        with wave.open(wav_path, "rb") as w:
            raw = w.readframes(w.getnframes())
    samples = struct.unpack(f"<{len(raw) // 2}h", raw)
    total = len(samples)
    duration = total / RATE
    step = max(1, total // BINS)
    out = []
    for b in range(BINS):
        chunk = samples[b * step:(b + 1) * step]
        if not chunk:
            out.append(0.0)
            continue
        # среднеквадратичное значение + немного пика — выглядит «музыкальнее»
        rms = (sum(s * s for s in chunk) / len(chunk)) ** 0.5
        pk = max(abs(s) for s in chunk)
        out.append(0.7 * rms + 0.3 * pk * 0.5)
    top = max(out) or 1
    return round(duration, 2), [round(v / top, 3) for v in out]


def load_existing():
    try:
        text = open(OUT, encoding="utf-8").read()
        return json.loads(text[text.index("{"):text.rindex("}") + 1])
    except (OSError, ValueError):
        return {}


def fmt(d):
    return f"{int(d // 60)}:{int(d % 60):02d}"


def main():
    old = load_existing()
    # волны треков с чужих сайтов сохраняем
    data = {k: v for k, v in old.items() if k.startswith("http")}

    args = sys.argv[1:]
    if len(args) == 3 and args[0] == "--remote":
        url, local = args[1], args[2]
        d, p = peaks_for(local)
        data[url] = {"d": d, "p": p}
        print(f"  ✓ {url}  {fmt(d)}")

    files = sorted(f for f in os.listdir(AUDIO) if f.lower().endswith((".mp3", ".m4a", ".wav")))
    for f in files:
        try:
            d, p = peaks_for(os.path.join(AUDIO, f))
        except Exception as e:  # noqa: BLE001
            print(f"  ! пропущен {f}: {e}", file=sys.stderr)
            continue
        data[f"audio/{f}"] = {"d": d, "p": p}
        print(f"  ✓ {f}  {fmt(d)}")

    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("/* Сгенерировано tools/make-peaks.py — вручную не редактировать */\n")
        fh.write("window.PEAKS = ")
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write(";\n")
    print(f"Готово: {OUT}")


if __name__ == "__main__":
    main()
