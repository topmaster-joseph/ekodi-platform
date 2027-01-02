"""READING-SAMPLE-001: 공개를 승인받은 책의 맛보기 한 장을 성경 낭독과 같은 AI 음성(남 M4·여 F5)으로 녹음한다.

본문 JSON의 lines 를 한 줄씩 읽고, 줄마다 시작 시각을 남긴다. 사람 목소리를 본뜨지 않는다.
"""
import importlib.util
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("bible", ROOT / "scripts/ekodi-voice/render-bible-narration.py")
bible = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bible)


def main(path):
    source = pathlib.Path(path)
    sample = json.loads(source.read_text(encoding="utf-8"))
    reader = bible.Reader(8, 0.98)
    sample["audio"] = {}
    for gender, voice in (("female", "F5"), ("male", "M4")):
        title = sample["title"].replace("1장.", "일장,").replace("“", "").replace("”", "")
        parts = [reader.quiet(0.15), reader.say(title, voice), reader.quiet(0.9)]
        at, starts = sum(p.size for p in parts), []
        for line in sample["lines"]:
            starts.append(round(at / reader.rate, 2))
            chunk = [reader.say(line.replace("“", "").replace("”", ""), voice), reader.quiet(0.5)]
            parts += chunk
            at += sum(p.size for p in chunk)
        reader.encode(parts, source.with_name(f"{sample['id']}-{gender}.mp3"))
        sample["audio"][gender] = {"starts": starts, "duration": round(at / reader.rate, 2)}
    sample["synthetic"] = True
    source.write_text(json.dumps(sample, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({"id": sample["id"], "retried": reader.retried, **{k: v["duration"] for k, v in sample["audio"].items()}}))


if __name__ == "__main__":
    main(sys.argv[1])
