"""EKODI 라이브 쇼츠 · 방송에서 핵심 말씀을 찾는다. (LIVE-SHORTS-002)
말소리를 작업 서버 안에서 글로 옮긴 뒤(외부 AI로 보내지 않음, 원고는 저장·출력하지 않음) 방송 전체 내용을 가장 잘 대표하는 문장을 고른다.
건강·기도 대상자처럼 개인 사정이 드러날 수 있는 문장과 진행 안내는 뺀다."""
import collections, math, os, re, subprocess, tempfile
import numpy as np

RATE = 16000
PRIVATE = re.compile(r'환우|환자|병원|수술|투병|항암|암\s?투병|치료|입원|퇴원|장례|소천|이혼|기도\s?제목|기도해\s?주|위해서?\s?기도|전화번호|계좌|집사님|권사님|장로님|성도님|어린이|학생')
STAGE = re.compile(r'마이크|화면|들리시|들리나|잠시만|잠깐만|광고|헌금|주보|식사|주차|찬송가|일어나|앉으|박수|시작하겠|마치겠|카메라|녹화|방송')
CUE = re.compile(r'핵심|중요|기억|결국|바로|오늘\s?(본문|말씀)|말씀은|우리는|우리가|믿음|은혜|사랑|복음|예수|하나님|그러므로|때문입니다')
ENDING = re.compile(r'(다|요|까|죠|라|자|네|오|멘)[.?!。?]?$')

def target_seconds(total):
  """방송 길이에 맞춘 쇼츠 전체 길이(초). 최대 30초."""
  return 15 if total < 600 else 20 if total < 1800 else 25 if total < 3600 else 30

def listen(path, model):
  """말소리 구간마다 (시작초, 끝초, 글)을 돌려준다. 음악으로 들리는 구간은 버린다."""
  import sherpa_onnx as so
  cfg = so.VadModelConfig(); cfg.silero_vad.model = os.path.join(model, 'silero_vad.onnx'); cfg.sample_rate = RATE
  cfg.silero_vad.min_silence_duration = .4; cfg.silero_vad.min_speech_duration = .4; cfg.silero_vad.max_speech_duration = 11
  vad = so.VoiceActivityDetector(cfg, buffer_size_in_seconds=60)
  ear = so.OfflineRecognizer.from_sense_voice(model=os.path.join(model, 'model.int8.onnx'), tokens=os.path.join(model, 'tokens.txt'), num_threads=os.cpu_count() or 2, use_itn=True, language='ko')
  out = []
  def drain():
    while not vad.empty():
      s = vad.front; start, x = s.start / RATE, np.array(s.samples, dtype=np.float32); vad.pop()
      st = ear.create_stream(); st.accept_waveform(RATE, x); ear.decode_stream(st)
      if 'BGM' not in (st.result.event or ''): out.append((start, start + len(x) / RATE, st.result.text.strip()))
  with tempfile.TemporaryFile() as raw:
    subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], stdout=raw, check=True)
    raw.seek(0)
    while chunk := raw.read(512 * 2 * 64):
      x = np.frombuffer(chunk[:len(chunk) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768
      for i in range(0, len(x) // 512 * 512, 512): vad.accept_waveform(x[i:i + 512])
      drain()
    vad.flush(); drain()
  return out

def join(parts, longest):
  """짧게 끊긴 말을 이어 문장으로 만든다. 문장이 끝난 곳에서는 잇지 않는다."""
  out = []
  for a, b, text in parts:
    if out and not ENDING.search(out[-1][2]) and a - out[-1][1] < .9 and b - out[-1][0] <= longest: out[-1] = (out[-1][0], b, f'{out[-1][2]} {text}')
    else: out.append((a, b, text))
  return out

def solid(text):
  """음성 인식은 '수 술'처럼 띄어쓰기가 흩어져서, 공백과 기호를 모두 없앤 글로 비교한다."""
  return re.sub(r'[^가-힣a-zA-Z0-9]', '', text)

def grams(text):
  text = solid(text); return collections.Counter(text[i:i + 2] for i in range(len(text) - 1))

def pick(parts, total, title, body):
  """전체 내용을 대표하는 문장을 body초 안에서 고른다. 방송 순서대로 돌려준다."""
  lines = [(a, b, t) for a, b, t in join(parts, min(11, body)) if 2.2 <= b - a <= body and len(re.sub(r'\W', '', t)) >= 8]
  if not lines: return []
  bags = [grams(t) for *_, t in lines]; seen = collections.Counter(g for bag in bags for g in bag); n = len(bags)
  vec = [{g: (1 + math.log(c)) * math.log(1 + n / seen[g]) for g, c in bag.items()} for bag in bags]
  # 여러 문장에 되풀이되는 말일수록 방송의 중심 주제다(한 번만 나온 말은 중심에서 뺀다).
  whole = collections.Counter()
  for v in vec:
    size = math.sqrt(sum(x * x for x in v.values())) or 1
    for g, x in v.items():
      if seen[g] > 1: whole[g] += x / size
  def like(a, b):
    size = math.sqrt(sum(x * x for x in a.values()) * sum(x * x for x in b.values())) or 1
    return sum(x * b.get(g, 0) for g, x in a.items()) / size
  name = grams(title); scored = []
  for i, (a, b, t) in enumerate(lines):
    if PRIVATE.search(solid(t)) or STAGE.search(solid(t)): continue
    if a < min(60, total * .04) or b > total - min(45, total * .04): continue
    score = like(vec[i], whole) + .25 * like(vec[i], name) + .08 * min(2, len(CUE.findall(solid(t)))) + (.12 if ENDING.search(t) else 0)
    scored.append((score * (1 if b - a >= 3.5 else .8), i))
  chosen, used = [], 0
  while scored:
    # 이미 고른 문장과 비슷한 말은 뒤로 미룬다.
    best = max(scored, key=lambda s: s[0] - .5 * max((like(vec[s[1]], vec[j]) for j in chosen), default=0)); scored.remove(best)
    a, b, _ = lines[best[1]]
    if used + b - a + .5 <= body: chosen.append(best[1]); used += b - a + .5
    if len(chosen) == 5 or body - used < 2.7: break
  return [(max(0, lines[i][0] - .2), min(total, lines[i][1] + .3)) for i in sorted(chosen)]

if __name__ == '__main__':   # 점검: 말소리를 찾는지 개수만 확인한다(내용은 출력하지 않는다).
  import sys
  heard = listen(sys.argv[1], sys.argv[2]); print('speech segments', len(heard)); assert heard and all(t for *_, t in heard)
