"""매일묵상 쇼츠 낭독 · 모델에 들어 있는 기본 목소리로 읽는다(특정인의 목소리를 복제하지 않음, 외부 유료 서비스 없음).
장면별 음성을 만들고 30초 안에 들어가게 맞춘다. 넘치면 질문 → 주제 순으로 낭독만 빼고 화면 글은 그대로 둔다."""
import os, re
import numpy as np

RATE = 44100
DIGITS = ('', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구')

def sino(n):
  """1~999를 한자어 수로 읽는다(119 → 백십구)."""
  out = ''
  for unit, name in ((100, '백'), (10, '십')):
    d, n = divmod(n, unit)
    if d: out += ('' if d == 1 else DIGITS[d]) + name
  return out + DIGITS[n]

def month(n): return {6: '유', 10: '시'}.get(n, sino(n)) + '월'

def spoken_passage(ref):
  """'열왕기상 1:1-10' → '열왕기상 일장 일절에서 십절'. 절 뒤의 a·b(상·하반절)는 읽지 않는다."""
  m = re.match(r'^(.+?)\s*(\d+)(?::(\d+)[ab]?(?:\s*[-~]\s*(?:(\d+):)?(\d+)[ab]?)?)?$', ref.strip())
  if not m: return re.sub(r'\d+', lambda x: sino(int(x[0])), ref)
  book, c1, v1, c2, v2 = m.groups(); unit = '편' if book.startswith('시편') else '장'
  text = f'{book} {sino(int(c1))}{unit}'
  if v1: text += f' {sino(int(v1))}절'
  if v2: text += '에서 ' + (f'{sino(int(c2))}{unit} ' if c2 else '') + f'{sino(int(v2))}절'
  return text

def lines(item, day, closing):
  clean = lambda t: re.sub(r'\d+', lambda x: sino(int(x[0])), re.sub(r'[‘’“”"\'()]', '', t)).strip()
  end = lambda t: t if t[-1] in '.?!' else t + '.'
  return {'intro': f"에코디 매일묵상. {end(clean(item['theme']))}" if item['curated'] else '에코디 매일묵상.',
          'passage': f"{month(day.month)} {sino(day.day)}일, {spoken_passage(item['passage'])}.",
          'key': end(clean(item['key'])), 'question': end(clean(item['question'])), 'prayer': end(clean(item['prayer'])), 'outro': end(clean(closing.replace('\n', ' ')))}

class Voice:
  def __init__(self, model, config, portrait):
    self.speaker = config['voices'][config['portraits'][os.path.basename(portrait)]]['speakerId']  # 사진과 음성의 성별을 맞춘다
    import sherpa_onnx as so
    f = lambda n: os.path.join(model, n); self.so, self.c = so, config
    m = so.OfflineTtsSupertonicModelConfig(duration_predictor=f('duration_predictor.int8.onnx'), text_encoder=f('text_encoder.int8.onnx'), vector_estimator=f('vector_estimator.int8.onnx'),
                                           vocoder=f('vocoder.int8.onnx'), tts_json=f('tts.json'), unicode_indexer=f('unicode_indexer.bin'), voice_style=f('voice.bin'))
    self.tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=m, num_threads=2)))
  def say(self, text, speed):
    g = self.so.GenerationConfig(); g.sid = self.speaker; g.speed = speed; g.num_steps = self.c['steps']; g.extra = {'lang': 'ko'}
    a = self.tts.generate(text, g); x = np.array(a.samples, dtype=np.float32)
    if a.sample_rate != RATE or not np.all(np.isfinite(x)) or np.max(np.abs(x)) < .02: raise RuntimeError('음성이 비정상입니다')
    loud = np.where(np.abs(x) > .01)[0]; x = x[max(0, loud[0] - 1500):loud[-1] + 4000].copy()
    x[-3000:] *= np.linspace(1, 0, 3000); return x * (.13 / np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)))

def plan(voice, text, names, seconds, lead=.45, tail=.4, least=3.0):
  """(장면 길이 목록, 장면별 음성)을 돌려준다. 어떻게 해도 넘치면 None."""
  base = voice.c['speed']
  for skip, speed in ((), base), ((), base * 1.08), (('question',), base), (('question',), base * 1.08):
    clips = {n: voice.say(text[n], speed) for n in names if n not in skip}
    need = [max(least, len(clips[n]) / RATE + lead + tail) if n in clips else least for n in names]
    if sum(need) <= seconds: break
  else: return None
  extra = (seconds - sum(need)) / len(names)
  return [n + extra for n in need], clips

def mix(path, music, durations, clips, names, lead=.45):
  """배경음(-1~1 배열) 위에 낭독을 얹는다. 말하는 동안 배경음을 낮춘다."""
  import wave
  total = len(music); track = np.zeros(total, np.float32); duck = np.ones(total, np.float32); at = 0.0
  for name, length in zip(names, durations):
    if name in clips:
      x = clips[name]; s = int((at + lead) * RATE); e = min(total, s + len(x)); track[s:e] += x[:e - s]; duck[max(0, s - RATE // 5):min(total, e + RATE // 5)] = .3
    at += length
  k = RATE // 4; duck = np.convolve(np.pad(duck, (k, k), 'edge'), np.ones(k) / k, 'same')[k:-k]
  out = music * duck * .55 + track; out *= min(2.2, .92 / np.max(np.abs(out)))
  with wave.open(path, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((out * 32767).astype('<i2').tobytes())
