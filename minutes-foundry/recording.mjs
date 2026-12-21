// Offline capture adapter: browser-local Blob only, no upload or transcription.
// Call startLocalRecording only from explicit user action in a secure context.
// Online remote tracks require a separate consent-aware Meet integration.
export const RECORDING_LIMITS = Object.freeze({ maxBytes: 32 * 1024 * 1024, maxDurationMs: 60 * 60 * 1000 });
export async function startLocalRecording({ consent, mediaDevices, Recorder, maxBytes = RECORDING_LIMITS.maxBytes, maxDurationMs = RECORDING_LIMITS.maxDurationMs } = {}) {
  if (consent?.accepted !== true || consent?.purpose !== 'local-meeting-recording') throw new Error('recording_consent_required');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > RECORDING_LIMITS.maxBytes || !Number.isSafeInteger(maxDurationMs) || maxDurationMs < 1 || maxDurationMs > RECORDING_LIMITS.maxDurationMs) throw new Error('invalid_recording_limits');
  mediaDevices ??= globalThis.navigator?.mediaDevices;
  Recorder ??= globalThis.MediaRecorder;
  if (typeof mediaDevices?.getUserMedia !== 'function' || typeof Recorder !== 'function') throw new Error('recording_unavailable');
  const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
  const closeTracks = () => { for (const track of stream.getTracks()) track.stop(); };
  let recorder;
  try { recorder = new Recorder(stream); } catch (e) { closeTracks(); throw e; }
  let chunks = [], bytes = 0, fail = null, finished = false, timeout;
  let resolveDone, rejectDone;
  const done = new Promise((resolve,reject) => { resolveDone=resolve; rejectDone=reject; });
  // Prevent an unhandled browser rejection when a recorder fails before the UI calls stop().
  done.catch(()=>{});
  const cleanup = () => { clearTimeout(timeout); closeTracks(); };
  const settle = () => {
    if(finished) return;
    finished=true; cleanup();
    if(fail) { chunks=[]; rejectDone(fail); return; }
    const audio = new Blob(chunks,{type:recorder.mimeType || chunks[0]?.type || 'application/octet-stream'});
    chunks=[];
    if(!audio.size) rejectDone(new Error('empty_recording')); else resolveDone(audio);
  };
  const stop = () => {
    if(!finished && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch (error) { fail ??= error; settle(); }
    }
    return done;
  };
  recorder.addEventListener('dataavailable', event => {
    if(finished || fail || !event.data?.size) return;
    bytes += event.data.size;
    if(bytes > maxBytes) { fail = new Error('recording_size_limit'); chunks=[]; stop(); return; }
    chunks.push(event.data);
  });
  recorder.addEventListener('stop', settle, {once:true});
  recorder.addEventListener('error', event => { fail = event.error || new Error('recording_error'); stop(); settle(); }, {once:true});
  for (const track of stream.getTracks()) track.addEventListener?.('ended',()=>{if(!finished){fail=new Error('microphone_ended');stop();settle();}},{once:true});
  try { recorder.start(1000); timeout=setTimeout(stop,maxDurationMs); } catch (error) { fail=error; settle(); throw error; }
  return Object.freeze({
    get state(){ return finished?'inactive':recorder.state; },
    get bytes(){ return bytes; },
    pause(){ if(recorder.state==='recording') recorder.pause(); },
    resume(){ if(recorder.state==='paused') recorder.resume(); },
    stop,
    done,
  });
}
