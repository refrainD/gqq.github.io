// 用 Web Audio 合成的轻音乐，无需外部音频文件
const MELODY = [
  [64, 0], [64, 0.42], [64, 0.84],
  [64, 1.26], [64, 1.68], [64, 2.1],
  [64, 2.52], [67, 2.94], [60, 3.36], [62, 3.78], [64, 4.2],
];
const LOOP_DURATION = 8.4;

export function createAudio() {
  let context = null;
  let master = null;
  let scheduler = null;
  let nextLoopTime = 0;
  let playing = false;

  function ensureContext() {
    if (context) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio 不可用');
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
  }

  function midiToFrequency(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function playBell(frequency, start) {
    const duration = 1.6;
    const fundamental = context.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.value = frequency;

    const overtone = context.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.value = frequency * 2.01;

    const fundamentalGain = context.createGain();
    fundamentalGain.gain.setValueAtTime(0.0001, start);
    fundamentalGain.gain.exponentialRampToValueAtTime(0.12, start + 0.012);
    fundamentalGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    const overtoneGain = context.createGain();
    overtoneGain.gain.setValueAtTime(0.0001, start);
    overtoneGain.gain.exponentialRampToValueAtTime(0.045, start + 0.012);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.7);

    fundamental.connect(fundamentalGain).connect(master);
    overtone.connect(overtoneGain).connect(master);

    fundamental.start(start);
    overtone.start(start);
    fundamental.stop(start + duration + 0.05);
    overtone.stop(start + duration + 0.05);
  }

  function scheduleLoop(baseTime) {
    for (const [midi, offset] of MELODY) {
      playBell(midiToFrequency(midi), baseTime + offset);
    }
  }

  function tick() {
    if (!context) return;
    while (nextLoopTime < context.currentTime + 2) {
      scheduleLoop(nextLoopTime);
      nextLoopTime += LOOP_DURATION;
    }
  }

  async function toggle() {
    ensureContext();
    if (context.state === 'suspended') await context.resume();

    if (playing) {
      playing = false;
      window.clearInterval(scheduler);
      scheduler = null;
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0, context.currentTime, 0.12);
      return false;
    }

    playing = true;
    nextLoopTime = context.currentTime + 0.15;
    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setValueAtTime(0.0001, context.currentTime);
    master.gain.setTargetAtTime(0.32, context.currentTime, 0.25);
    scheduleLoop(nextLoopTime);
    nextLoopTime += LOOP_DURATION;
    scheduler = window.setInterval(tick, 500);
    return true;
  }

  return {
    toggle,
    isPlaying: () => playing,
  };
}
