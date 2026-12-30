"""BIBLE-NARRATION-KRV-001: pre-render the public-domain KRV1961 Bible with vendor stock voices.

No speaker is cloned and nothing is synthesized on request. One MP3 per chapter plus the start
time of every verse, so the reading page can follow, skip and change speed on a real recording.
`--lineup` renders a short comparison of every built-in voice for the owner to listen to.
"""
import argparse
import hashlib
import json
import pathlib
import subprocess
import tempfile
import time

PACKAGE = "1.3.1"
REVISION = "724fb5abbf5502583fb520898d45929e62f02c0b"
ROOT = pathlib.Path(__file__).resolve().parents[2]
NUMBERS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"]


def sino(n):
    """1..199 in Sino-Korean, the way chapter numbers are read aloud."""
    out = ""
    if n >= 100:
        out, n = "백", n - 100
    if n >= 10:
        out += ("" if n < 20 else NUMBERS[n // 10]) + "십"
    return out + NUMBERS[n % 10]


def spoken(text):
    """Only what cannot be pronounced is dropped; the words of the verse are never changed."""
    if text.strip() == "(없음)":
        return ""
    for mark in "()[]「」―":
        text = text.replace(mark, " ")
    return " ".join(text.replace("…", ", ").split())


def heading(book_id, name, chapter):
    return f"{name} {sino(chapter)}{'편' if book_id == 'PSA' else '장'}"


def plausible(text, seconds):
    """Skipped or looping speech shows up as an impossible reading speed."""
    letters = len(text.replace(" ", ""))
    return seconds > 0.25 and (letters < 6 or 2.2 <= letters / seconds <= 11)


class Reader:
    def __init__(self, steps, speed):
        import numpy
        import supertonic
        from supertonic.config import MODEL_CONFIGS
        if supertonic.__version__ != PACKAGE or MODEL_CONFIGS["supertonic-3"].get("revision") != REVISION:
            raise RuntimeError("tts_version_not_pinned")
        self.np, self.steps, self.speed = numpy, steps, speed
        self.tts = supertonic.TTS(model="supertonic-3", auto_download=True, intra_op_num_threads=4)
        self.rate = self.tts.sample_rate
        self.retried = 0

    def say(self, text, voice):
        style = self.tts.get_voice_style(voice)
        np = self.np
        for attempt in range(4):
            audio, _ = self.tts.synthesize(text, voice_style=style, total_steps=self.steps + attempt, speed=self.speed, lang="ko", silence_duration=0.2)
            audio = np.asarray(audio, dtype="float32").reshape(-1)
            loud = np.flatnonzero(np.abs(audio) > 0.006) if audio.size else []
            if len(loud):
                audio = np.clip(audio[max(0, loud[0] - 1200):loud[-1] + 2600], -1, 1)
                if np.all(np.isfinite(audio)) and plausible(text, audio.size / self.rate):
                    return audio
            self.retried += 1
        raise RuntimeError(f"implausible_audio:{voice}:{text[:24]}")

    def quiet(self, seconds):
        return self.np.zeros(round(seconds * self.rate), dtype="float32")

    def encode(self, parts, path):
        import soundfile
        with tempfile.TemporaryDirectory() as tmp:
            wav = f"{tmp}/a.wav"
            soundfile.write(wav, self.np.concatenate(parts), self.rate, subtype="PCM_16")
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-af", "loudnorm=I=-18:TP=-2:LRA=9", "-ac", "1", "-ar", "24000",
                            "-c:a", "libmp3lame", "-b:a", "48k", "-metadata", "artist=EKODI AI Narration", "-metadata", "comment=AI-generated voice", str(path)], check=True)


def render_chapter(reader, book, chapter, voice, out):
    parts = [reader.quiet(0.15), reader.say(heading(book["bookId"], book["bookNameKo"], chapter["chapter"]), voice), reader.quiet(0.7)]
    starts = {"0": 0}
    at = sum(p.size for p in parts)
    for verse in chapter["verses"]:
        starts[str(verse["verse"])] = round(at / reader.rate, 2)
        text = spoken(verse["text"])
        if not text:
            continue
        chunk = [reader.say(text, voice), reader.quiet(0.38)]
        parts += chunk
        at += sum(p.size for p in chunk)
    out.mkdir(parents=True, exist_ok=True)
    mp3 = out / f"{chapter['chapter']}.mp3"
    reader.encode(parts, mp3)
    source = "\n".join(v["text"] for v in chapter["verses"])
    (out / f"{chapter['chapter']}.json").write_text(json.dumps({
        "schema": "ekodi.bible.narration.v1", "book": book["bookId"], "chapter": chapter["chapter"], "voice": voice, "synthetic": True,
        "duration": round(at / reader.rate, 2), "starts": starts,
        "sourceSha256": hashlib.sha256(source.encode()).hexdigest(), "audioSha256": hashlib.sha256(mp3.read_bytes()).hexdigest(),
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return at / reader.rate


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--books", default="")
    p.add_argument("--chapters", default="", help="e.g. 35 or 1-10; empty means the whole book")
    p.add_argument("--voices", default="male=M4,female=F5")
    p.add_argument("--out", required=True)
    p.add_argument("--steps", type=int, default=8)
    p.add_argument("--speed", type=float, default=0.98)
    p.add_argument("--lineup", action="store_true")
    o = p.parse_args()
    reader, out, began, total = Reader(o.steps, o.speed), pathlib.Path(o.out), time.time(), 0
    if o.lineup:
        out.mkdir(parents=True, exist_ok=True)
        text = "여호와는 나의 목자시니 내가 부족함이 없으리로다. 그가 나를 푸른 초장에 누이시며 쉴만한 물 가으로 인도하시는도다"
        for name, prefix in (("male", "M"), ("female", "F")):
            parts = []
            for n in range(1, 6):
                parts += [reader.say(f"{NUMBERS[n]}번 목소리입니다.", f"{prefix}{n}"), reader.quiet(0.5), reader.say(text, f"{prefix}{n}"), reader.quiet(1.1)]
            reader.encode(parts, out / f"lineup-{name}.mp3")
    first, _, last = o.chapters.partition("-")
    failed = []
    for book_id in filter(None, o.books.split(",")):
        book = json.loads((ROOT / f"bible/data/krv/{book_id}.json").read_text(encoding="utf-8"))
        for chapter in book["chapters"]:
            if first and not int(first) <= chapter["chapter"] <= int(last or first):
                continue
            for pair in o.voices.split(","):
                gender, voice = pair.split("=")
                # 한 장이 실패해도 나머지 녹음은 살린다. 빠진 장은 화면이 기기 음성으로 읽고, 작업은 끝에 실패로 남는다.
                try:
                    total += render_chapter(reader, book, chapter, voice, out / gender / book_id)
                except RuntimeError as error:
                    failed.append(f"{gender}/{book_id}/{chapter['chapter']} {error}")
        print(json.dumps({"book": book_id, "audioSec": round(total), "wallSec": round(time.time() - began), "retried": reader.retried}), flush=True)
    out.mkdir(parents=True, exist_ok=True)
    (out / "failed.txt").write_text("\n".join(failed), encoding="utf-8")


if __name__ == "__main__":
    main()
