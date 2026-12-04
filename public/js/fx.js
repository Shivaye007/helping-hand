/**
 * @fileoverview Sensory feedback helpers: Web Audio synthesizer, haptics, and canvas confetti.
 */

let audioCtx = null;
let isSoundMuted = localStorage.getItem("hh_sound_muted") === "true";

/**
 * Returns whether synthesized UI sound effects are muted.
 * @returns {boolean}
 */
export function getSoundMuted() {
  return isSoundMuted;
}

/**
 * Toggles sound mute state and persists it in localStorage.
 * @returns {boolean} New mute state.
 */
export function toggleSoundMute() {
  isSoundMuted = !isSoundMuted;
  localStorage.setItem("hh_sound_muted", isSoundMuted);
  return isSoundMuted;
}

function playToneSequence(ctx, freqs, type, stepSec, durationSec, volume) {
  const now = ctx.currentTime;
  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + idx * stepSec);
    gain.gain.setValueAtTime(volume, now + idx * stepSec);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * stepSec + durationSec);
    osc.start(now + idx * stepSec);
    osc.stop(now + idx * stepSec + durationSec);
  });
}

/**
 * Plays a lightweight synthesized UI sound via the Web Audio API.
 * @param {"click"|"success"|"celebrate"} [type="click"] - Sound preset.
 */
export function playSynthSound(type = "click") {
  if (isSoundMuted) return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    audioCtx = audioCtx || new AudioCtor();
    if (audioCtx.state === "suspended") audioCtx.resume();

    if (type === "click") {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.04);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === "success") {
      playToneSequence(audioCtx, [523.25, 659.25, 783.99], "triangle", 0.07, 0.22, 0.12);
    } else if (type === "celebrate") {
      playToneSequence(audioCtx, [523.25, 659.25, 783.99, 1046.5], "sine", 0.08, 0.35, 0.14);
    }
  } catch {}
}

/**
 * Triggers short mobile vibration feedback when supported.
 * @param {number[]} [pattern=[15]] - Vibration duration pattern in milliseconds.
 */
export function haptic(pattern = [15]) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {}
}

/**
 * Cryptographically secure pseudo-random float in [0, 1).
 * @returns {number}
 */
export function secureRandom() {
  if (window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] / 4294967296;
  }
  return 0.5;
}

let confettiActive = false;

/**
 * Launches a lightweight canvas confetti burst.
 * @param {number} [durationMs=2400] - Animation duration in milliseconds.
 */
export function launchConfetti(durationMs = 2400) {
  const canvas = document.getElementById("confetti-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ["#FFC83D", "#12B5A6", "#FF6B5E", "#7B5CFA", "#FF6EB4", "#38BDF8", "#A3E635"];
  const particles = Array.from({ length: 65 }, () => ({
    x: secureRandom() * canvas.width,
    y: secureRandom() * -canvas.height * 0.3,
    size: secureRandom() * 8 + 4,
    color: colors[Math.floor(secureRandom() * colors.length)],
    speedX: (secureRandom() - 0.5) * 6,
    speedY: secureRandom() * 4 + 3,
    rot: secureRandom() * 360,
    rotSpeed: (secureRandom() - 0.5) * 10
  }));

  confettiActive = true;
  const startTime = Date.now();

  function render() {
    if (!confettiActive) return;
    if (Date.now() - startTime > durationMs) {
      confettiActive = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.speedX;
      p.y += p.speedY;
      p.rot += p.rotSpeed;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.4);
      ctx.restore();
    }
    requestAnimationFrame(render);
  }
  render();
}
