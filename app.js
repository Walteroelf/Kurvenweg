(function () {
  'use strict';
  const B = 1000, H = 640;
  const BREITEN = [100, 78, 58];
  const F = { dunkel: '#0D2B4E', hellblau: '#4DB2E6', blau: '#0067B1', gruen: '#46A84A', hellgruen: '#A6D27A', gelb: '#FFD100', orange: '#F39200', silber: '#B9C1C8', weiss: '#FFFFFF' };
  const ARTEN = [
    { form: 'kreis', farbe: F.gelb, name: 'gelbe Kreise' },
    { form: 'dreieck', farbe: F.gruen, name: 'grüne Dreiecke' },
    { form: 'quadrat', farbe: F.hellblau, name: 'blaue Quadrate' }
  ];
  const $ = id => document.getElementById(id);
  const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  const speicher = {
    lesen() { try { return JSON.parse(localStorage.getItem('kurvenweg')) || {}; } catch (e) { return {}; } },
    schreiben(d) { try { localStorage.setItem('kurvenweg', JSON.stringify(d)); } catch (e) { /* ohne Speicher spielbar */ } }
  };
  let daten = speicher.lesen();
  let breiteNr = [0, 1, 2].includes(daten.breite) ? daten.breite : 0;

  /* ---------- Weg berechnen: Catmull-Rom, dann gleichmäßig alle 4 Einheiten ---------- */
  function bahn(p) {
    const roh = [];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)];
      for (let s = 0; s < 60; s++) {
        const t = s / 60;
        const k = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        roh.push({ x: k(0), y: k(1) });
      }
    }
    roh.push({ x: p[p.length - 1][0], y: p[p.length - 1][1] });
    const aus = [roh[0]];
    let rest = 4;
    for (let i = 1; i < roh.length; i++) {
      let a = roh[i - 1]; const b = roh[i]; let d = abstand(a, b);
      while (d >= rest) {
        const t = rest / d;
        a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        aus.push(a); d -= rest; rest = 4;
      }
      rest -= d;
    }
    aus.push(roh[roh.length - 1]);
    return aus;
  }

  function baue(nr, w) {
    const W = WEGE[nr], p = bahn(W.punkte), n = p.length - 1;
    const idx = t => Math.round(t * n);
    const quer = (t, seite, weit) => {
      const i = idx(t), a = p[Math.max(i - 2, 0)], b = p[Math.min(i + 2, n)], l = abstand(a, b) || 1;
      return { x: p[i].x - (b.y - a.y) / l * seite * weit, y: p[i].y + (b.x - a.x) / l * seite * weit, i };
    };
    return {
      nr, w, p, n, def: W,
      wasser: (W.wasser || []).map(t => ({ von: idx(t) - 9, bis: idx(t) + 9, nass: false })),
      steine: (W.steine || []).map(([t, s]) => Object.assign(quer(t, s, w * 0.24), { r: w * 0.24, getroffen: false })),
      marken: (W.marken || []).map(([t, s, art]) => Object.assign(quer(t, s, w * 0.25), { r: Math.max(13, w * 0.17), art, weg: false })),
      tor: W.wechsel ? { i: idx(W.wechsel[0]), art: W.wechsel[1] } : null
    };
  }

  const ziel = (s, i) => (s.tor && i >= s.tor.i) ? s.tor.art : s.def.sammeln;

  /* ---------- Zeichnen ---------- */
  function form(c, art, x, y, r) {
    const a = ARTEN[art];
    c.beginPath();
    if (a.form === 'kreis') c.arc(x, y, r, 0, 7);
    else if (a.form === 'dreieck') { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.1, y + r * 0.75); c.lineTo(x - r * 1.1, y + r * 0.75); c.closePath(); }
    else c.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
    c.fillStyle = a.farbe; c.fill();
    c.lineWidth = Math.max(2, r * 0.18); c.strokeStyle = F.dunkel; c.lineJoin = 'round'; c.stroke();
  }
  function linie(c, p, von, bis, breite, farbe, ende) {
    c.beginPath(); c.moveTo(p[von].x, p[von].y);
    for (let i = von + 1; i <= bis; i++) c.lineTo(p[i].x, p[i].y);
    c.lineWidth = breite; c.strokeStyle = farbe; c.lineCap = ende || 'round'; c.lineJoin = 'round'; c.stroke();
  }
  function stein(c, x, y, r) {
    c.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * 6.283, q = r * (k % 2 ? 0.88 : 1.05);
      c[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath(); c.fillStyle = F.silber; c.fill(); c.lineWidth = 3; c.strokeStyle = F.dunkel; c.lineJoin = 'round'; c.stroke();
  }
  function wellen(c, x, y, g) {
    c.strokeStyle = F.dunkel; c.lineWidth = 3; c.lineCap = 'round';
    for (const dy of [-g * 0.5, g * 0.5]) {
      c.beginPath(); c.moveTo(x - g, y + dy);
      c.quadraticCurveTo(x - g / 2, y + dy - g * 0.6, x, y + dy);
      c.quadraticCurveTo(x + g / 2, y + dy + g * 0.6, x + g, y + dy); c.stroke();
    }
  }
  function strecke(c, s) {
    c.fillStyle = F.hellgruen; c.fillRect(0, 0, B, H);
    linie(c, s.p, 0, s.n, s.w + 10, F.dunkel);
    linie(c, s.p, 0, s.n, s.w, F.weiss);
    for (const z of s.wasser) {
      linie(c, s.p, z.von, z.bis, s.w + 10, F.hellblau, 'butt');
      const m = s.p[(z.von + z.bis) >> 1]; wellen(c, m.x, m.y, s.w * 0.22);
    }
    if (s.tor) {
      const i = s.tor.i, a = s.p[i - 2], b = s.p[i + 2], l = abstand(a, b), nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l, m = s.p[i], h = s.w / 2 + 6;
      c.setLineDash([10, 8]); c.beginPath(); c.moveTo(m.x - nx * h, m.y - ny * h); c.lineTo(m.x + nx * h, m.y + ny * h);
      c.lineWidth = 6; c.strokeStyle = F.dunkel; c.lineCap = 'butt'; c.stroke(); c.setLineDash([]);
      const seite = m.y + ny * (h + 24) > 30 && m.y + ny * (h + 24) < H - 30 ? 1 : -1;
      form(c, s.tor.art, m.x + nx * (h + 24) * seite, m.y + ny * (h + 24) * seite, 18);
    }
    for (const st of s.steine) stein(c, st.x, st.y, st.r);
    for (const m of s.marken) if (!m.weg) form(c, m.art, m.x, m.y, m.r);
    const a = s.p[0], z = s.p[s.n], r = s.w * 0.36;
    c.lineWidth = 4; c.strokeStyle = F.dunkel;
    c.beginPath(); c.arc(a.x, a.y, r, 0, 7); c.fillStyle = F.gruen; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(a.x - r * 0.3, a.y - r * 0.45); c.lineTo(a.x + r * 0.5, a.y); c.lineTo(a.x - r * 0.3, a.y + r * 0.45); c.closePath(); c.fillStyle = F.dunkel; c.fill();
    [[r, F.orange], [r * 0.66, F.weiss], [r * 0.33, F.orange]].forEach(([q, f]) => { c.beginPath(); c.arc(z.x, z.y, q, 0, 7); c.fillStyle = f; c.fill(); c.stroke(); });
  }

  /* ---------- Spiel ---------- */
  const blatt = $('blatt'), ctx = blatt.getContext('2d');
  let S = null, stand = null, finger = null;

  function frisch() {
    return { i: 0, spur: [], fehlerOrte: [], rand: 0, nass: 0, steine: 0, richtig: 0, falsch: 0, draussen: false, fertig: false, zuletzt: null, stift: false };
  }
  function starte(nr) {
    S = baue(nr, BREITEN[breiteNr]); stand = frisch(); finger = null;
    $('start').hidden = true; $('spiel').hidden = false; $('ende').hidden = true;
    document.querySelector('.band').hidden = true;
    regeln(); sage('Setze beim grünen Start auf.'); passe(); male();
  }
  function regeln() {
    const r = [], art = S.def.sammeln === undefined ? null : ziel(S, stand.i);
    if (art !== null) r.push([c => form(c, art, 20, 20, 12), 'Sammle ' + ARTEN[art].name]);
    if (S.wasser.length) r.push([c => { c.fillStyle = F.hellblau; c.fillRect(0, 0, 40, 40); wellen(c, 20, 20, 14); }, 'Spring übers Wasser']);
    if (S.steine.length) r.push([c => stein(c, 20, 20, 15), 'Fahr um die Steine']);
    if (!r.length) r.push([c => { linie(c, [{ x: 6, y: 30 }, { x: 34, y: 10 }], 0, 1, 18, F.dunkel); linie(c, [{ x: 6, y: 30 }, { x: 34, y: 10 }], 0, 1, 12, F.weiss); }, 'Bleib auf dem Weg']);
    $('regeln').replaceChildren(...r.map(([bild, text]) => {
      const d = document.createElement('div'); d.className = 'regel';
      const c = document.createElement('canvas'); c.width = c.height = 80; const x = c.getContext('2d'); x.scale(2, 2); bild(x);
      const t = document.createElement('span'); t.textContent = text; d.append(c, t); return d;
    }));
  }
  const sage = t => { $('hinweis').textContent = t; };

  function passe() {
    if (!S) return;
    const f = $('feld'), k = Math.min(f.clientWidth / B, f.clientHeight / H), q = window.devicePixelRatio || 1;
    if (k <= 0) return;
    blatt.style.width = B * k + 'px'; blatt.style.height = H * k + 'px';
    blatt.width = Math.round(B * k * q); blatt.height = Math.round(H * k * q);
    male();
  }
  function male() {
    if (!S) return;
    ctx.setTransform(blatt.width / B, 0, 0, blatt.height / H, 0, 0);
    strecke(ctx, S);
    ctx.lineCap = 'round';
    for (const t of stand.spur) {
      ctx.beginPath(); ctx.moveTo(t.a.x, t.a.y); ctx.lineTo(t.b.x, t.b.y);
      ctx.lineWidth = 9; ctx.strokeStyle = t.gut ? F.dunkel : F.orange; ctx.stroke();
    }
    for (const o of stand.fehlerOrte) { ctx.beginPath(); ctx.arc(o.x, o.y, 15, 0, 7); ctx.lineWidth = 6; ctx.strokeStyle = F.orange; ctx.stroke(); }
    /* Hier geht es weiter */
    if (!finger && !stand.fertig && stand.zuletzt) {
      ctx.beginPath(); ctx.arc(stand.zuletzt.x, stand.zuletzt.y, 24, 0, 7); ctx.lineWidth = 12; ctx.strokeStyle = F.dunkel; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = F.gelb; ctx.stroke();
    }
  }

  /* nächster Wegpunkt, nur in der Nähe der bisherigen Stelle: Abkürzen zählt nicht */
  function naechster(q, von, bis) {
    let best = von, d = Infinity;
    for (let i = Math.max(0, von); i <= Math.min(S.n, bis); i++) { const e = abstand(q, S.p[i]); if (e < d) { d = e; best = i; } }
    return { i: best, d };
  }
  function schritt(q) {
    const vorher = stand.zuletzt || q;
    const t = naechster(q, stand.i - 12, stand.i + 24);
    const drin = t.d <= S.w / 2;
    if (!drin && !stand.draussen) { stand.rand++; sage('Über den Rand. Zurück auf den Weg.'); }
    if (drin && stand.draussen) sage('Weiter so.');
    stand.draussen = !drin;
    if (t.d <= S.w && t.i > stand.i) stand.i = t.i;
    stand.spur.push({ a: vorher, b: q, gut: drin });
    stand.zuletzt = q;
    for (const z of S.wasser) if (!z.nass && t.i > z.von + 1 && t.i < z.bis - 1 && t.d <= S.w / 2 + 5) { z.nass = true; stand.nass++; stand.fehlerOrte.push(q); sage('Platsch! Beim Wasser abheben.'); }
    for (const st of S.steine) if (!st.getroffen && abstand(q, st) < st.r + 3) { st.getroffen = true; stand.steine++; stand.fehlerOrte.push(q); sage('Stein berührt.'); }
    for (const m of S.marken) if (!m.weg && abstand(q, m) < m.r + 5) {
      m.weg = true;
      if (m.art === ziel(S, m.i)) stand.richtig++; else { stand.falsch++; stand.fehlerOrte.push({ x: m.x, y: m.y }); sage('Das war eine andere Form.'); }
    }
    if (S.tor && !stand.gewechselt && stand.i >= S.tor.i) { stand.gewechselt = true; regeln(); sage('Neue Regel: Sammle ' + ARTEN[S.tor.art].name + '.'); }
    if (stand.i >= S.n - 3 && abstand(q, S.p[S.n]) < S.w / 2) schluss();
  }

  function ort(e) { const r = blatt.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * B, y: (e.clientY - r.top) / r.height * H }; }

  function aufsetzen(q) {
    if (!stand.zuletzt) {
      if (abstand(q, S.p[0]) > Math.max(S.w * 0.7, 45)) { sage('Setze beim grünen Start auf.'); return false; }
      stand.zuletzt = q; sage('Los geht’s.'); return true;
    }
    /* nach dem Wasser landen */
    for (const z of S.wasser) if (stand.i >= z.von - 16 && stand.i < z.bis) {
      const t = naechster(q, z.bis, z.bis + 22);
      if (t.d <= S.w / 2 && t.i >= z.bis) { stand.i = t.i; stand.zuletzt = q; stand.draussen = false; sage('Gut gesprungen.'); return true; }
    }
    if (abstand(q, stand.zuletzt) <= Math.max(S.w * 0.7, 45)) { stand.zuletzt = q; return true; }
    sage('Mach beim gelben Ring weiter.'); return false;
  }

  blatt.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (stand.fertig) return;
    /* Wer mit Stift spielt, darf die Hand auflegen: dann zählen Berührungen nicht */
    if (e.pointerType === 'pen') { stand.stift = true; if (finger && finger.art !== 'pen') finger = null; }
    else if (stand.stift && e.pointerType === 'touch') return;
    if (finger) return;
    const q = ort(e);
    if (!aufsetzen(q)) return;
    finger = { id: e.pointerId, art: e.pointerType };
    try { blatt.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
    schritt(q); male();
  });
  blatt.addEventListener('pointermove', e => {
    if (!finger || e.pointerId !== finger.id || stand.fertig) return;
    e.preventDefault();
    const liste = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    for (const ev of liste) {
      const q = ort(ev), a = stand.zuletzt, n = Math.max(1, Math.ceil(abstand(a, q) / 5));
      for (let k = 1; k <= n && !stand.fertig; k++) schritt({ x: a.x + (q.x - a.x) * k / n, y: a.y + (q.y - a.y) * k / n });
    }
    male();
  });
  function abheben(e) { if (finger && e.pointerId === finger.id) { finger = null; male(); } }
  blatt.addEventListener('pointerup', abheben);
  blatt.addEventListener('pointercancel', abheben);
  blatt.addEventListener('contextmenu', e => e.preventDefault());

  function schluss() {
    stand.fertig = true; finger = null;
    const soll = S.marken.filter(m => m.art === ziel(S, m.i)).length;
    const z = [[stand.rand === 0, stand.rand === 0 ? 'Immer auf dem Weg geblieben' : 'Über den Rand: ' + stand.rand + ' mal']];
    if (S.wasser.length) z.push([stand.nass === 0, stand.nass === 0 ? 'Trocken übers Wasser' : 'Ins Wasser: ' + stand.nass + ' mal']);
    if (S.steine.length) z.push([stand.steine === 0, stand.steine === 0 ? 'Kein Stein berührt' : 'Steine berührt: ' + stand.steine]);
    if (S.marken.length) {
      z.push([stand.richtig === soll, 'Richtig gesammelt: ' + stand.richtig + ' von ' + soll]);
      if (stand.falsch) z.push([false, 'Falsch gesammelt: ' + stand.falsch]);
    }
    const alles = z.every(x => x[0]);
    $('endeTitel').textContent = alles ? 'Alles richtig!' : 'Angekommen!';
    $('bilanz').replaceChildren(...z.map(([gut, text]) => { const li = document.createElement('li'); li.textContent = (gut ? '✓ ' : '→ ') + text; if (!gut) li.className = 'nochmal'; return li; }));
    $('weiter').hidden = S.nr >= WEGE.length - 1;
    daten.fertig = daten.fertig || {};
    const k = S.nr + '-' + breiteNr;
    daten.fertig[k] = daten.fertig[k] === 2 || alles ? 2 : 1;
    speicher.schreiben(daten);
    sage(''); male(); $('ende').hidden = false; $('nochmal').focus();
  }

  /* ---------- Übersicht ---------- */
  function liste() {
    $('spiel').hidden = true; $('start').hidden = false; S = null;
    document.querySelector('.band').hidden = false;
    $('liste').replaceChildren(...WEGE.map((W, nr) => {
      const li = document.createElement('li'), k = document.createElement('button');
      k.type = 'button'; k.className = 'weg';
      const c = document.createElement('canvas'); c.width = 400; c.height = 256; c.setAttribute('aria-hidden', 'true');
      const x = c.getContext('2d'); x.scale(0.4, 0.4); strecke(x, baue(nr, BREITEN[breiteNr]));
      const text = (t, kl) => { const s = document.createElement('span'); s.className = kl; s.textContent = t; return s; };
      k.append(c, text((nr + 1) + '. ' + W.name, 'nr'), text(W.was, 'was'));
      const f = (daten.fertig || {})[nr + '-' + breiteNr];
      if (f) k.append(text(f === 2 ? '✓ Alles richtig' : '✓ Geschafft', 'fertig'));
      k.addEventListener('click', () => starte(nr)); li.append(k); return li;
    }));
  }
  document.querySelectorAll('input[name=breite]').forEach(r => {
    r.checked = Number(r.value) === breiteNr;
    r.addEventListener('change', () => { breiteNr = Number(r.value); daten.breite = breiteNr; speicher.schreiben(daten); liste(); });
  });
  $('zurueck').addEventListener('click', liste);
  $('neu').addEventListener('click', () => starte(S.nr));
  $('nochmal').addEventListener('click', () => starte(S.nr));
  $('weiter').addEventListener('click', () => starte(S.nr + 1));
  $('ansehen').addEventListener('click', () => { $('ende').hidden = true; sage('Orange zeigt, wo du noch üben kannst. Weiter mit „Neu“ oder „Alle Wege“.'); });
  $('loeschen').addEventListener('click', () => { if (confirm('Alle geschafften Wege auf diesem Gerät löschen?')) { daten = { breite: breiteNr }; speicher.schreiben(daten); liste(); } });
  window.addEventListener('resize', passe);
  new ResizeObserver(passe).observe($('feld'));
  document.fonts && document.fonts.ready.then(passe);
  liste();
})();
