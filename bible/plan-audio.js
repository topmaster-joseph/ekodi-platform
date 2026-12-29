// EKODI-BIBLE-READING-PLAN-001 — 본문 낭독기 (기기 음성, 외부 전송·유료 음성 없음)
//
// - 절 단위로 읽는다. 속도를 바꾸거나 이어 들으면 지금 읽던 절부터 다시 시작한다.
// - 안드로이드 크롬은 speechSynthesis.pause()가 동작하지 않으므로, 일시정지는
//   낭독을 취소하고 위치만 기억하는 방식으로 구현한다.
import { chooseKoreanVoice, koreanVoices, preferredKoreanDeviceVoice } from './devotion-voice-catalog.js';

export const SPEEDS = Object.freeze([0.5, 0.6, 0.8, 1, 1.2, 1.5, 1.8, 2]);
export function safeSpeed(value) { return SPEEDS.includes(Number(value)) ? Number(value) : 1; }

// 보통 속도(1배) 한국어 낭독을 1분에 약 330자로 본 어림값
export function listeningMinutes(characters, speed) {
  return Math.max(1, Math.round(characters / (330 * safeSpeed(speed))));
}

export function createBiblePlayer(win, { onChange = () => {}, speed = 1, voiceURI = '' } = {}) {
  const synth = win.speechSynthesis;
  const Utterance = win.SpeechSynthesisUtterance;
  const supported = Boolean(synth && Utterance);
  let items = [];
  let index = 0;
  let status = 'idle'; // idle | playing | paused | done | error
  let run = 0;
  let timer = 0;
  let current = null; // 크롬이 재생 중인 발화를 수거해 onend를 잃지 않도록 붙잡아 둔다.
  let rate = safeSpeed(speed);
  let voice = String(voiceURI || '');

  const voices = () => { try { return koreanVoices(synth?.getVoices?.() || []); } catch { return []; } };
  const notify = () => onChange({ status, index, total: items.length });

  function silence() {
    run += 1;
    win.clearTimeout(timer);
    current = null;
    if (supported && (synth.speaking || synth.pending)) { synth.cancel(); return true; }
    return false;
  }
  function speak(id) {
    if (id !== run) return;
    if (index >= items.length) { status = 'done'; index = 0; current = null; notify(); return; }
    const utterance = new Utterance(items[index]);
    const list = voices();
    const chosen = (voice && chooseKoreanVoice(list, 'auto', voice)) || preferredKoreanDeviceVoice(list);
    utterance.lang = 'ko-KR';
    utterance.rate = rate;
    if (chosen) utterance.voice = chosen;
    utterance.onend = () => { if (id === run) { index += 1; speak(id); } };
    utterance.onerror = () => { if (id === run) { silence(); status = 'error'; notify(); } };
    current = utterance;
    notify();
    try { synth.speak(utterance); } catch { silence(); status = 'error'; notify(); }
  }
  function start(at) {
    if (!supported || !items.length) return;
    index = Math.min(items.length - 1, Math.max(0, at));
    const cancelled = silence();
    status = 'playing';
    const id = run;
    // 취소 직후의 speak()를 무시하는 브라우저가 있어 잠시 뒤 시작한다. 취소가 없었다면
    // 바로 시작해야 iOS가 사용자의 누름으로 인정한다.
    if (cancelled) { notify(); timer = win.setTimeout(() => speak(id), 80); } else speak(id);
  }

  return {
    supported,
    voices,
    get status() { return status; },
    get speed() { return rate; },
    // 본문을 불러오는 동안 iOS의 '누름' 권한이 사라지지 않게, 누른 순간 빈 발화를 한 번 보낸다.
    unlock() {
      if (!supported || synth.speaking) return;
      const blank = new Utterance(' ');
      blank.volume = 0;
      try { synth.speak(blank); } catch { /* 낭독 시작 때 다시 시도 */ }
    },
    load(next) { silence(); items = next; index = 0; status = 'idle'; notify(); },
    play() { start(index); },
    playFrom(at) { start(at); },
    pause() { if (status !== 'playing') return; silence(); status = 'paused'; notify(); },
    stop() { silence(); index = 0; status = 'idle'; notify(); },
    step(delta) {
      if (status === 'playing') start(index + delta);
      else { index = Math.min(items.length - 1, Math.max(0, index + delta)); if (status !== 'paused') status = 'paused'; notify(); }
    },
    setSpeed(value) { rate = safeSpeed(value); if (status === 'playing') start(index); else notify(); },
    setVoice(uri) { voice = String(uri || ''); if (status === 'playing') start(index); },
  };
}
