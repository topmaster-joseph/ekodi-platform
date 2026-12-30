// EKODI-BIBLE-READING-PLAN-001 — 본문 낭독기 (외부 전송·유료 음성 없음)
//
// - BIBLE-NARRATION-KRV-001: 미리 녹음한 남·여 낭독이 있는 장은 그 음원으로, 아직 없는 장은 기기 음성으로 읽는다.
// - 절 단위로 읽는다. 속도를 바꾸거나 이어 들으면 지금 읽던 절부터 다시 시작한다.
// - 안드로이드 크롬은 speechSynthesis.pause()가 동작하지 않으므로, 일시정지는
//   낭독을 취소하고 위치만 기억하는 방식으로 구현한다.
import { koreanVoices, preferredKoreanDeviceVoice } from './devotion-voice-catalog.js';

// 최고관리자가 견본(남 M4·여 F5)을 받고 2026-12-30 공개를 승인했다. ready를 끄면 서버도 음원을 내보내지 않는다.
export const NARRATION = Object.freeze({ ready: true, base: '/bible/narration/krv', voices: Object.freeze([['female', '여자 목소리'], ['male', '남자 목소리']]) });
export function safeNarrator(value) { return value === 'male' ? 'male' : 'female'; }

export const SPEEDS = Object.freeze([0.5, 1, 1.5, 2]);
export function safeSpeed(value) { return SPEEDS.includes(Number(value)) ? Number(value) : 1; }

// 보통 속도(1배) 한국어 낭독을 1분에 약 330자로 본 어림값
export function listeningMinutes(characters, speed) {
  return Math.max(1, Math.round(characters / (330 * safeSpeed(speed))));
}

// 읽을 항목: { text, at: { book, chapter, verse } } — 장 제목은 verse 0. 글자만 있으면 기기 음성으로만 읽는다.
export function createBiblePlayer(win, { onChange = () => {}, speed = 1, narrator = 'female', recorded = NARRATION.ready } = {}) {
  const synth = win.speechSynthesis;
  const Utterance = win.SpeechSynthesisUtterance;
  const deviceOk = Boolean(synth && Utterance);
  const audio = recorded && win.Audio ? new win.Audio() : null;
  const supported = Boolean(deviceOk || audio);
  const chapters = new Map(); // 음원 주소 → 절별 시작 시각(없는 장은 null)
  let items = [];
  let index = 0;
  let status = 'idle'; // idle | playing | paused | done | error
  let source = audio ? 'narration' : 'device';
  let run = 0;
  let timer = 0;
  let current = null; // 크롬이 재생 중인 발화를 수거해 onend를 잃지 않도록 붙잡아 둔다.
  let rate = safeSpeed(speed);
  let who = safeNarrator(narrator);

  const voices = () => { try { return koreanVoices(synth?.getVoices?.() || []); } catch { return []; } };
  const notify = () => onChange({ status, index, total: items.length, source });

  function silence() {
    run += 1;
    win.clearTimeout(timer);
    current = null;
    if (audio) { audio.ontimeupdate = audio.onended = audio.onerror = audio.onloadedmetadata = null; audio.pause(); }
    if (deviceOk && (synth.speaking || synth.pending)) { synth.cancel(); return true; }
    return false;
  }
  function fail() { silence(); status = 'error'; notify(); }

  function read(id) {
    if (id !== run) return;
    if (index >= items.length) { silence(); status = 'done'; index = 0; notify(); return; }
    if (audio && items[index].at) void playRecorded(id); else speak(id);
  }

  function speak(id) {
    if (!deviceOk) { fail(); return; }
    source = 'device';
    const utterance = new Utterance(items[index].text);
    const chosen = preferredKoreanDeviceVoice(voices());
    utterance.lang = 'ko-KR';
    utterance.rate = rate;
    if (chosen) utterance.voice = chosen;
    utterance.onend = () => { if (id === run) { index += 1; read(id); } };
    utterance.onerror = () => { if (id === run) fail(); };
    current = utterance;
    notify();
    try { synth.speak(utterance); } catch { fail(); }
  }

  async function chapterStarts(url) {
    if (!chapters.has(url)) {
      const data = await win.fetch(`${url}.json`).then(r => (r.ok ? r.json() : null)).catch(() => undefined);
      if (data === undefined) return null; // 연결이 끊긴 경우는 기억하지 않고 다음에 다시 찾는다.
      chapters.set(url, data?.starts || null);
    }
    return chapters.get(url);
  }

  async function playRecorded(id) {
    const { book, chapter, verse } = items[index].at;
    const url = `${NARRATION.base}/${who}/${book}/${chapter}`;
    const starts = await chapterStarts(url);
    if (id !== run) return;
    if (!(starts && verse in starts)) { speak(id); return; }
    source = 'narration';
    // 같은 장에서 화면의 항목이 이어지는 데까지만 읽는다. (일부 절만 읽는 본문은 그 절에서 멈춘다)
    let last = index;
    while (items[last + 1]?.at?.book === book && items[last + 1].at.chapter === chapter && items[last + 1].at.verse > items[last].at.verse && items[last + 1].at.verse in starts) last += 1;
    const following = Object.values(starts).filter(t => t > starts[items[last].at.verse]);
    const stopAt = following.length ? Math.min(...following) : Infinity;
    const finish = () => { if (id === run) { audio.pause(); index = last + 1; read(id); } };
    const useDevice = () => { if (id === run) { chapters.set(url, null); silence(); const next = run; speak(next); } };
    const begin = () => {
      audio.onloadedmetadata = null;
      audio.currentTime = starts[verse];
      audio.playbackRate = rate;
      audio.ontimeupdate = () => {
        if (id !== run) return;
        if (audio.currentTime >= stopAt) { finish(); return; }
        let at = index;
        while (at < last && audio.currentTime >= starts[items[at + 1].at.verse] - 0.05) at += 1;
        if (at !== index) { index = at; notify(); }
      };
    };
    audio.onended = finish;
    audio.onerror = useDevice;
    notify();
    if (audio.dataset?.track === url && audio.readyState > 0) begin();
    else {
      audio.onloadedmetadata = begin;
      audio.src = `${url}.mp3`;
      if (audio.dataset) audio.dataset.track = url;
    }
    try { audio.muted = false; audio.defaultPlaybackRate = rate; await audio.play(); }
    catch (error) {
      if (id !== run) return;
      // 브라우저가 자동 재생을 막은 경우에는 멈춘 상태로 두고, 듣기를 한 번 더 누르면 이어진다.
      if (error?.name === 'NotAllowedError') { silence(); status = 'paused'; notify(); } else useDevice();
    }
  }

  function start(at) {
    if (!supported || !items.length) return;
    index = Math.min(items.length - 1, Math.max(0, at));
    const cancelled = silence();
    status = 'playing';
    const id = run;
    // 취소 직후의 speak()를 무시하는 브라우저가 있어 잠시 뒤 시작한다. 취소가 없었다면
    // 바로 시작해야 iOS가 사용자의 누름으로 인정한다.
    if (cancelled) { notify(); timer = win.setTimeout(() => read(id), 80); } else read(id);
  }
  function stop() { silence(); index = 0; status = 'idle'; notify(); }

  return {
    supported,
    get status() { return status; },
    get speed() { return rate; },
    get narrator() { return who; },
    // 본문을 불러오는 동안 '누름' 권한이 사라지지 않게, 누른 순간 소리 없는 재생을 한 번 해 둔다.
    unlock() {
      if (audio && audio.paused !== false) {
        audio.muted = true;
        if (audio.dataset) delete audio.dataset.track;
        audio.src = '/bible/silence.mp3';
        audio.play()?.catch?.(() => {});
      }
      if (!deviceOk || synth.speaking) return;
      const blank = new Utterance(' ');
      blank.volume = 0;
      try { synth.speak(blank); } catch { /* 낭독 시작 때 다시 시도 */ }
    },
    load(next) { silence(); items = next.map(item => (typeof item === 'string' ? { text: item } : item)); index = 0; status = 'idle'; notify(); },
    play() { start(index); },
    playFrom(at) { start(at); },
    pause() { if (status !== 'playing') return; silence(); status = 'paused'; notify(); },
    stop,
    // 처음으로: 속도는 1배, 위치는 맨 앞
    reset() { rate = 1; stop(); },
    step(delta) {
      if (status === 'playing') start(index + delta);
      else { index = Math.min(items.length - 1, Math.max(0, index + delta)); if (status !== 'paused') status = 'paused'; notify(); }
    },
    setSpeed(value) {
      rate = safeSpeed(value);
      if (status === 'playing' && source === 'narration') { audio.defaultPlaybackRate = audio.playbackRate = rate; notify(); }
      else if (status === 'playing') start(index);
      else notify();
    },
    setNarrator(value) { who = safeNarrator(value); if (status === 'playing') start(index); else notify(); },
  };
}
