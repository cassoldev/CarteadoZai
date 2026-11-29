// Sons gerados no navegador (sem arquivos), como no ForestMon.
const CHAVE = 'carteado-mudo';
export function mudo() {
  try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; }
}
export function alternarMudo() {
  try { localStorage.setItem(CHAVE, mudo() ? '0' : '1'); } catch { /* sem armazenamento: vale só até recarregar */ }
}

// Sininho de dois tons: avisa que é a sua vez.
export function sininho() {
  if (mudo()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const c = new AC();
    const t = c.currentTime;
    [660, 880].forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.2, t + i * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.35);
      o.connect(g);
      g.connect(c.destination);
      o.start(t + i * 0.16);
      o.stop(t + i * 0.16 + 0.4);
    });
    setTimeout(() => c.close(), 1200);
  } catch { /* sem áudio: segue sem som */ }
}
