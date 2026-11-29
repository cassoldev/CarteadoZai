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

// Pedido de truco: batida na mesa + grito rouco. Mais força (segurou o botão) = mais alto e mais longo;
// valor maior (seis, nove, doze) = mais agudo.
export function somTruco(forca = 0, valor = 3) {
  if (mudo()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const c = new AC();
    const t = c.currentTime;
    const vol = 0.3 + 0.4 * forca;
    const env = (g, pico, dur, ataque = 0.008) => {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(pico, t + ataque);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    };
    // batida: ruído filtrado + queda de grave
    const ruido = c.createBuffer(1, c.sampleRate * 0.15, c.sampleRate);
    ruido.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1; });
    const rs = c.createBufferSource();
    rs.buffer = ruido;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    const gr = c.createGain();
    env(gr, vol, 0.15);
    rs.connect(lp); lp.connect(gr); gr.connect(c.destination);
    rs.start(t);
    const bumbo = c.createOscillator();
    const gb = c.createGain();
    bumbo.frequency.setValueAtTime(170, t);
    bumbo.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    env(gb, vol * 1.2, 0.3);
    bumbo.connect(gb); gb.connect(c.destination);
    bumbo.start(t); bumbo.stop(t + 0.32);
    // grito: dente de serra por filtro, sobe um pouco e cai
    const dur = 0.35 + 0.5 * forca;
    const base = 150 + valor * 14;
    const voz = c.createOscillator();
    voz.type = 'sawtooth';
    voz.frequency.setValueAtTime(base, t + 0.05);
    voz.frequency.linearRampToValueAtTime(base * 1.25, t + 0.05 + dur * 0.4);
    voz.frequency.linearRampToValueAtTime(base * 0.9, t + 0.05 + dur);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 1.5;
    const gv = c.createGain();
    gv.gain.setValueAtTime(0.0001, t + 0.05);
    gv.gain.exponentialRampToValueAtTime(0.12 + 0.18 * forca, t + 0.1);
    gv.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + dur);
    voz.connect(bp); bp.connect(gv); gv.connect(c.destination);
    voz.start(t + 0.05); voz.stop(t + 0.1 + dur);
    setTimeout(() => c.close(), (dur + 0.6) * 1000);
  } catch { /* sem áudio: segue sem som */ }
}
