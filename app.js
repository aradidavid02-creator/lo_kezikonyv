{
const $ = i => document.getElementById(i);
// Elem készítése biztonságosan: a szöveg sosem kerül HTML-ként az oldalra.
const h = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) n.startsWith('on') ? e.addEventListener(n.slice(2), v) : v === true ? e.setAttribute(n, '') : v !== false && v != null && e.setAttribute(n, v); e.append(...k.flat().filter(x => x != null && x !== false)); return e; };
const tar = { get(k, d) { try { return JSON.parse(localStorage.getItem('lo-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('lo-' + k, JSON.stringify(v)); } catch {} } };
const nyom = (b, v) => b.setAttribute('aria-pressed', v);

/* Fejezetek */
const lapok = ['cimlap', 'betegseg', 'sutemeny', 'edzes', 'foldrol'];
function lap() {
  const c = lapok.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'cimlap';
  lapok.forEach(l => $(l).hidden = l !== c);
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + c ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (c !== 'foldrol') allj();
  scrollTo(0, 0);
}

/* AI: claude.ai oldalon beépítve, GitHub Pages-en saját kulccsal */
let sample = null, tts = null;
const vanAI = () => !!sample || !!window.LO_KULCS?.get();
const RENDSZER = `Magyarul válaszolsz egy lótulajdonosnak, rövid, egyszerű mondatokban. Lovas egészségügyi tájékoztató vagy, nem állatorvos.
Szabályok:
- Első sor: a sürgősség, pontosan így kezdve: "Sürgősség:" és utána "azonnal állatorvos", "még ma állatorvos" vagy "figyeld, és pár napon belül vizsgáltasd meg".
- Utána a két-három legvalószínűbb ok, mindegyiknél egy mondatban, mi szól mellette. Jelezd, ha bizonytalan vagy.
- Utána: mit tegyen most a gazda, és mit ne tegyen.
- A végén legfeljebb két kérdés, amely tisztázná a helyzetet.
- Kép esetén írd le, mit látsz ténylegesen. Ha a kép homályos vagy nem lovat mutat, mondd meg.
- Ne adj gyógyszeradagot, és ne javasolj gyógyszert állatorvosi utasítás nélkül. Kétség esetén a sürgősebb fokozatot válaszd.
- Ha a kérdés nem lóról szól, udvariasan tereld vissza.`;
async function kerdez(rendszer, uzenetek, kepek, onText) {
  if (sample) {
    const m = uzenetek.map((u, i) => i ? u : { role: u.role, content: rendszer + '\n\nA gazda üzenete:\n' + u.content });
    const lim = kepek.length ? await sample.limits() : null;
    if (kepek.length && !lim.images) throw new Error('Itt most nem tudok képet fogadni. Írd le szövegben, mit látsz.');
    const o = { cache: false, onText: e => onText?.(e.text) }; if (kepek.length) o.images = kepek;
    return (await sample(m, o)).text;
  }
  return window.LO_KULCS.kerdez(rendszer, uzenetek, kepek);
}
const hibaSzoveg = e => e?.code === 'rate_limited' ? 'Most túl sok a kérés. Várj egy percet, és próbáld újra.' : e?.code === 'not_granted' ? 'Nem kaptam engedélyt a Claude használatára. A tünetlista ettől még működik.' : e?.message && !e.code ? e.message : 'Az AI most nem válaszol. A tünetlista eredményét használhatod.';
// Egyszerű formázás (bekezdés, lista, félkövér) szövegcsomópontokból
function formaz(cel, szoveg) {
  const reszek = s => s.split(/\*\*(.+?)\*\*/g).map((r, i) => i % 2 ? h('b', {}, r) : r);
  const ki = []; let ul = null;
  for (const sor of szoveg.split('\n')) {
    const s = sor.trim(), li = s.match(/^(?:[-*•]|\d+[.)])\s+(.*)/);
    if (li) { if (!ul) ki.push(ul = h('ul')); ul.append(h('li', {}, reszek(li[1]))); }
    else { if (s) { ul = null; ki.push(h('p', {}, reszek(s.replace(/^#+\s*/, '')))); } }
  }
  cel.replaceChildren(...ki);
}

/* 1. Betegség */
const jel = new Set(); let kepek = [], tortenet = [], kuldottKepek = [], eddig = '';
const sima = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function felismer(szoveg) {
  const t = sima(szoveg), ki = new Set();
  for (const [id, x] of Object.entries(TUNETEK)) {
    const m = t.match(x.re); if (!m) continue;
    const elotte = t.slice(Math.max(0, m.index - 14), m.index), utana = t.slice(m.index + m[0].length, m.index + m[0].length + 10);
    if (/^(nem|nincs|alig|keves|harom)/.test(m[0]) || !(/\b(nem|nincs|nincsen|sem)\s(\w+\s)?$/.test(elotte) || /^\w*\s(nincs|sincs)/.test(utana))) ki.add(id);
  }
  return ki;
}
const szam = i => { const v = parseFloat($(i).value.replace(',', '.')); return Number.isFinite(v) ? v : null; };
function ertekel(szoveg, jelek, m) {
  const t = new Set([...jelek, ...felismer(szoveg)]), riaszt = [];
  if (m.ho > 38.3) { t.add('lazas'); riaszt.push('a hőmérséklete ' + String(m.ho).replace('.', ',') + ' °C'); }
  if (m.ho != null && m.ho < 36.5) riaszt.push('a hőmérséklete alacsony');
  if (m.pu > 50) { t.add('gyorspulzus'); riaszt.push('a pulzusa ' + m.pu); } if (m.le > 30) { t.add('nehezleg'); riaszt.push('a légzésszáma ' + m.le); }
  for (const id of t) if (TUNETEK[id].piros) riaszt.push(TUNETEK[id].n.toLowerCase());
  const mindl = BETEGSEGEK.map(b => { let p = 0, mind = 0; const e = []; for (const [k, s] of Object.entries(b.s)) { mind += s; if (t.has(k)) { p += s; e.push(k); } } return { b, p: p / Math.sqrt(mind), nyers: p, e }; }).filter(x => x.nyers).sort((a, b) => b.p - a.p), eros = mindl.filter(x => x.nyers >= 3);
  const lista = (eros.length ? eros : mindl).slice(0, 3); // kevés jelnél a gyengébb egyezést is megmutatjuk
  return { t, riaszt: [...new Set(riaszt)], lista };
}
// Mért értékek értékelése a felnőtt ló nyugalmi értékeihez képest
const MERES = [
  { k: 'ho', n: 'Hőmérséklet', e: ' °C', ok: [37.2, 38.3], hat: [30, 44], sok: 'lázas, hívd az állatorvost', keves: v => v < 36.5 ? 'túl alacsony, hívd az állatorvost' : 'kicsit alacsony, mérd meg újra' },
  { k: 'pu', n: 'Pulzus', e: '/perc', ok: [24, 44], hat: [10, 250], sok: v => v > 50 ? 'túl magas, hívd az állatorvost' : 'kicsit magas, mérd meg újra 10 perc nyugalom után', keves: 'alacsony, számold újra egy teljes percig' },
  { k: 'le', n: 'Légzés', e: '/perc', ok: [8, 20], hat: [2, 200], sok: v => v > 30 ? 'túl szapora, hívd az állatorvost' : 'kicsit szapora, mérd meg újra 10 perc nyugalom után', keves: 'alacsony, számold újra egy teljes percig' }
];
const hibasMeres = m => MERES.filter(x => m[x.k] != null && (m[x.k] < x.hat[0] || m[x.k] > x.hat[1]));
const meresLista = m => MERES.filter(x => m[x.k] != null).map(x => { const v = m[x.k], f = s => typeof s === 'function' ? s(v) : s, baj = v > x.ok[1] ? f(x.sok) : v < x.ok[0] ? f(x.keves) : ''; return h('li', {}, x.n + ': ', h('b', {}, String(v).replace('.', ',') + x.e), baj ? h('span', { class: 's3' }, ', ' + baj) : ', rendben'); });
const SURG = { 3: 'Azonnal hívj állatorvost', 2: 'Még ma beszélj állatorvossal', 1: 'Pár napon belül vizsgáltasd meg' };
const talalat = (x, nyitva) => h('details', { class: 'talalat', open: nyitva }, h('summary', {}, x.b.n), h('p', { class: 'surg s' + x.b.surgos }, SURG[x.b.surgos]), h('p', {}, x.b.mi), h('p', { class: 'kis' }, 'Ezek illenek rá: ' + x.e.map(k => TUNETEK[k].n.toLowerCase()).join('; ')), h('ul', {}, x.b.tedd.map(s => h('li', {}, s))), h('p', {}, h('b', {}, x.b.ne)));

$('chipek').append(...['Has, emésztés', 'Láb, pata', 'Bőr, szőr', 'Légzés, láz', 'Szem, idegek'].map(c => h('div', {}, h('b', {}, c), h('div', { class: 'chip' }, Object.entries(TUNETEK).filter(([, x]) => x.cs === c).map(([id, x]) => h('button', { type: 'button', id: 'j-' + id, 'aria-pressed': 'false', onclick: e => { jel.has(id) ? jel.delete(id) : jel.add(id); nyom(e.currentTarget, jel.has(id)); } }, x.n))))));
$('bforras').append(...BETEGSEG_FORRASOK.map(([n, u]) => h('li', {}, h('a', { href: u }, n))));

async function kicsinyit(f) {
  const url = URL.createObjectURL(f);
  try {
    const i = new Image(); i.src = url; await i.decode();
    const a = Math.min(1, 1400 / Math.max(i.naturalWidth, i.naturalHeight)), c = h('canvas'); c.width = Math.round(i.naturalWidth * a); c.height = Math.round(i.naturalHeight * a);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error()), 'image/jpeg', .85));
  } finally { URL.revokeObjectURL(url); }
}
const kepElem = b => h('img', { src: URL.createObjectURL(b), alt: 'Feltöltött fénykép' });
function elonezet() { $('elonezet').replaceChildren(...kepek.map(k => h('button', { type: 'button', 'aria-label': 'Fénykép eltávolítása', onclick: () => { kepek = kepek.filter(x => x !== k); elonezet(); } }, kepElem(k)))); }
async function hozzaad(fajlok) {
  let hiba = '';
  for (const f of [...fajlok].filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))) {
    if (kepek.length >= 3) { hiba = 'Egyszerre legfeljebb három képet küldhetsz.'; break; }
    try { kepek.push(await kicsinyit(f)); } catch { hiba = 'Ezt a képet nem tudom megnyitni. Próbáld JPG vagy PNG formában.'; }
  }
  elonezet(); aiAllapot(hiba);
}
$('kepgomb').onclick = () => $('kep').click();
$('kep').onchange = e => { hozzaad(e.target.files); e.target.value = ''; };
$('urlap').ondragover = e => { e.preventDefault(); $('urlap').classList.add('rajta'); };
$('urlap').ondragleave = () => $('urlap').classList.remove('rajta');
$('urlap').ondrop = e => { e.preventDefault(); $('urlap').classList.remove('rajta'); hozzaad(e.dataTransfer.files); };
$('tunet').onpaste = e => { if (e.clipboardData.files.length) { e.preventDefault(); hozzaad(e.clipboardData.files); } };
$('tunet').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('urlap').requestSubmit(); } };

let esetSzam = 0;
$('urlap').onsubmit = e => { e.preventDefault(); kuldes(false); };
// Bejelölt tünethez és méréshez nem kell AI: azt az oldal maga értékeli, kulcs és fiók nélkül.
async function kuldes(kertAI) {
  const szoveg = $('tunet').value.trim(), m = { ho: szam('homerseklet'), pu: szam('pulzus'), le: szam('legzes') }, valasztott = [...jel].map(k => TUNETEK[k].n);
  const meres = [m.ho != null && 'hőmérséklet ' + String(m.ho).replace('.', ',') + ' °C', m.pu != null && 'pulzus ' + m.pu, m.le != null && 'légzés ' + m.le].filter(Boolean).join(', ');
  if (!szoveg && !valasztott.length && !kepek.length && !meres) { aiAllapot('Jelölj be legalább egy tünetet, írj be egy mért értéket, vagy írd le, mit látsz.'); return; }
  const rossz = hibasMeres(m); if (rossz.length) { aiAllapot('Nézd meg újra ezt az értéket: ' + rossz.map(x => x.n.toLowerCase()).join(', ') + '. Ilyen értéke nem lehet egy lónak.'); return; }
  const eset = esetSzam, uj = kepek; eddig += '\n' + szoveg;
  const teljes = [szoveg, valasztott.length && 'Bejelölt tünetek: ' + valasztott.join('; '), meres && 'Mért értékek: ' + meres].filter(Boolean).join('\n') || 'Nézd meg a képet, mi lehet a baj?';
  $('chat').append(h('div', { class: 'en' }, uj.length ? h('div', { class: 'kepek' }, uj.map(kepElem)) : null, ...teljes.split('\n').map(s => h('p', {}, s))));
  const r = ertekel(eddig, jel, m), o = h('div', { class: 'o' });
  if (r.riaszt.length) o.append(h('div', { class: 'veszely' }, h('b', {}, 'Hívd most az állatorvost'), h('span', {}, 'Figyelmeztető jel: ' + r.riaszt.join('; ') + '.')));
  const ai = vanAI() && (kertAI || !!szoveg || !!uj.length), aiHely = h('div', { style: 'display:grid;gap:10px' });
  if (ai) { aiHely.append(h('p', {}, uj.length ? 'Nézem a képet és a tüneteket…' : 'Átgondolom a tüneteket…')); o.append(aiHely); }
  const mert = meresLista(m); if (mert.length) o.append(h('div', {}, h('b', {}, 'Mért értékek'), h('ul', {}, mert)));
  if (r.lista.length) o.append(h('b', {}, ai ? 'A tünetlista szerint ezek jöhetnek szóba' : 'Ezek jöhetnek szóba'), ...r.lista.map((x, i) => talalat(x, !ai && i === 0)));
  else if (mert.length && !szoveg && !valasztott.length) o.append(h('p', {}, r.riaszt.length ? 'Jelöld be a tüneteket is, és megmutatom, mi állhat mögötte.' : 'Az értékekből nem látszik vészjel, de ez nem zár ki betegséget. Ha mást is észreveszel rajta, jelöld be a listában.'));
  else if (!ai && (szoveg || valasztott.length)) o.append(h('p', {}, 'Ebből még nem tudok betegségre következtetni. Írj több részletet, vagy jelölj be tüneteket a listából: mióta tart, eszik-e, sántít-e, lázas-e?'));
  // Pontosító kérdés: a szóba jöhető bajok még be nem jelölt jelei
  const tovabb = [...new Set(r.lista.flatMap(x => Object.entries(x.b.s).sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e[0])))].filter(k => !r.t.has(k) && TUNETEK[k].cs).slice(0, 6);
  if (tovabb.length) o.append(h('div', {}, h('b', {}, 'Látod rajta ezek közül valamelyiket is?'), h('div', { class: 'chip', style: 'margin-bottom:0' }, tovabb.map(k => h('button', { type: 'button', onclick: ev => { ev.currentTarget.disabled = true; jel.add(k); nyom($('j-' + k), true); kuldes(false); } }, TUNETEK[k].n)))));
  if (!ai && vanAI()) o.append(h('div', {}, h('button', { type: 'button', onclick: ev => { ev.currentTarget.disabled = true; kuldes(true); } }, 'Kérdezd meg a Claude-ot is')));
  if (!ai && uj.length) o.append(h('p', {}, 'A képet itt csak bekapcsolt képelemzéssel tudom értékelni. Addig írd le szövegben, mit látsz rajta.'));
  $('chat').append(o); o.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  $('tunet').value = ''; kepek = []; elonezet(); $('ujra').hidden = false; $('kuld').textContent = 'Küldés'; aiAllapot();
  if (!ai) return;
  if (uj.length) kuldottKepek = [...kuldottKepek, ...uj].slice(-3);
  const uzenetek = [...tortenet, { role: 'user', content: teljes }];
  $('kuld').disabled = true;
  try {
    const v = await kerdez(RENDSZER, uzenetek, kuldottKepek, t => eset === esetSzam && formaz(aiHely, t));
    if (eset !== esetSzam) return;
    formaz(aiHely, v); tortenet = [...uzenetek, { role: 'assistant', content: v }];
  } catch (x) { if (eset === esetSzam) aiHely.replaceChildren(h('p', {}, hibaSzoveg(x))); }
  finally { $('kuld').disabled = false; }
};
$('ujra').onclick = () => { esetSzam++; tortenet = []; kuldottKepek = []; kepek = []; eddig = ''; jel.clear(); document.querySelectorAll('#chipek button').forEach(b => nyom(b, false)); $('chat').replaceChildren(); $('urlap').reset(); elonezet(); $('ujra').hidden = true; $('kuld').textContent = 'Mi lehet ez?'; };
function aiAllapot(hiba) {
  $('aiallapot').textContent = hiba || (vanAI() ? 'A bejelölt tüneteket és a mért értékeket az oldal maga értékeli. Szövegre és képre a Claude is válaszol.' : 'Kulcs és regisztráció nélkül működik.');
  $('kulcsdoboz').hidden = !!sample || !window.LO_KULCS || !!window.LO_KULCS.get();
  $('aiterv').style.display = vanAI() ? 'grid' : 'none'; $('aiterv').hidden = !vanAI();
}
$('kulcsment').onclick = () => { const k = $('apikulcs').value.trim(); if (!k) return; window.LO_KULCS.set(k); $('apikulcs').value = ''; aiAllapot(); };
function hivas() { const v = $('orvos').value.trim(); $('hivas').hidden = !/\d{6}/.test(v.replace(/\D/g, '')); $('hivas').href = 'tel:' + v.replace(/[^\d+]/g, ''); $('hivas').textContent = 'Hívás: ' + v; }
$('orvos').value = tar.get('orvos', ''); $('orvos').oninput = () => { tar.set('orvos', $('orvos').value); hivas(); }; hivas();

/* 2. Sütemények */
const valaszt = new Set(); let csakCukor = false, tobb = false, mutat_ = 24;
// „méz vagy melasz” jellegű sorok: bármelyik hozzávaló jó, amelyik szerepel benne
const to = s => { const t = sima(s); return t.length > 3 ? t.replace(/[aeiou]$/, '') : t; };
const vagy = r => r.h.filter(s => / vagy /.test(s)).map(s => sima(s).replace('melaszos ', ''));
// Ami a receptben elhagyható, azt nem kérjük számon
const elhagyhato = (r, c) => r.h.some(s => /elhagyható/.test(s) && new RegExp('\\b' + to(c)).test(sima(s)));
const benne = (r, c) => r.a.includes(c) || vagy(r).some(s => new RegExp('\\b' + to(c)).test(s));
const CIMKEK = [...new Set(RECEPTEK.flatMap(r => r.a))].map(c => [c, RECEPTEK.filter(r => benne(r, c)).length]).sort((a, b) => b[1] - a[1]);
// Beírt szó → címke (ragozva is: „répát”, „almával”), vagy szabad szó, amit a hozzávalók szövegében keresünk
function cimke(szo) {
  const t = sima(szo), sz = Object.entries(SZINONIMA).filter(([k]) => t.startsWith(k)).map(([k, c]) => [c, k.length]);
  const c = CIMKEK.filter(([c]) => t.startsWith(to(c))).map(([c]) => [c, to(c).length]);
  return [...sz, ...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (t.length > 2 ? CIMKEK.find(([c]) => sima(c).startsWith(t))?.[0] : null);
}
function receptek(marad) {
  if (marad !== true) mutat_ = 24; // új keresésnél elölről
  nyom($('szurmind'), !csakCukor); $('szurmind').className = csakCukor ? '' : 'fo'; nyom($('szuralacsony'), csakCukor); $('szuralacsony').className = csakCukor ? 'fo' : '';
  document.querySelectorAll('#hozzavalok [data-c]').forEach((b, i) => { nyom(b, valaszt.has(b.dataset.c)); b.hidden = !tobb && i >= 16 && !valaszt.has(b.dataset.c); });
  $('tobb').textContent = tobb ? 'Kevesebb hozzávaló' : 'Több hozzávaló';
  const szavak = $('keres').value.split(/[\s,;+]+/).filter(x => x.length > 1 && !/^(és|es|meg|vagy|van|egy|kis|friss|itthon)$/i.test(x));
  const tiltva = [...new Set(szavak.flatMap(x => Object.entries(TILTOTT).filter(([k]) => k === 'tea' ? /^tea(t|val)?$/.test(sima(x)) : sima(x).startsWith(k)).map(e => e[1])))];
  const kell = new Set(valaszt), szabad = [];
  for (const x of szavak) { const c = cimke(x); c ? kell.add(c) : szabad.push(sima(x)); }
  const ossz = kell.size;
  const ismeretlen = szabad.filter(x => !/^(viz|so|sot|sutopor|szodabikarbon)/.test(x) && !Object.keys(TILTOTT).some(k => x.startsWith(k)));
  const mind = RECEPTEK.filter(r => !csakCukor || r.cukor === 'alacsony').map(r => ({ r, hi: r.a.filter(c => !kell.has(c) && !elhagyhato(r, c) && !vagy(r).some(s => s.includes(to(c)) && [...kell].some(k => new RegExp('\\b' + to(k)).test(s)))) }));
  // Csak olyan recept jelenik meg, amelyhez minden hozzávaló be van jelölve
  const lista = ossz || szabad.length ? mind.filter(x => !x.hi.length) : mind;
  const uz = !ossz && !szabad.length ? lista.length + ' recept' : lista.length ? lista.length + ' recept jön ki abból, amid van' : ossz ? 'Csak ezekből még egyik recept sem jön ki.' : 'Írj be vagy jelölj be legalább egy hozzávalót.';
  // Javaslat: a legkevesebb hiányzó hozzávaló, amellyel új recept jönne ki
  const kozel = ossz ? mind.filter(x => x.hi.length && [...kell].some(c => benne(x.r, c))) : [], legk = Math.min(...kozel.map(x => x.hi.length)), jav = new Map();
  for (const x of kozel) if (x.hi.length === legk) { const k = x.hi.join(' + '); jav.set(k, [x.hi, (jav.get(k)?.[1] || 0) + 1]); }
  $('javaslat').hidden = !jav.size;
  $('javaslat').replaceChildren(h('b', {}, lista.length ? 'Ha ez is van otthon, még több recept kijön:' : 'Ha ez is van otthon, már kijön recept:'), h('div', { class: 'chip' }, [...jav].sort((a, b) => b[1][1] - a[1][1]).slice(0, 8).map(([k, [hi, n]]) => h('button', { type: 'button', onclick: () => { hi.forEach(c => valaszt.add(c)); receptek(); } }, '+ ' + k + ' (' + n + ' recept)'))));
  $('ismeretlen').hidden = !ismeretlen.length; $('ismeretlen').textContent = 'Ezt egyik recept sem használja: ' + ismeretlen.join(', ') + '.';
  $('talalatszam').textContent = uz; $('tiltva').hidden = !tiltva.length; $('tiltva').textContent = tiltva.join(', ') + ' árthat a lónak, ilyet ne tegyél a süteménybe.';
  $('torol').hidden = !ossz && !szabad.length;
  $('tovabbi').hidden = lista.length <= mutat_; $('tovabbi').textContent = 'További receptek (' + (lista.length - mutat_) + ')';
  $('receptek').replaceChildren(...lista.slice(0, mutat_).map(({ r }) => h('article', {}, h('h3', {}, r.n), h('span', { class: 'cimke' + (r.cukor === 'magas' ? ' m' : '') }, r.cukor === 'magas' ? 'Cukros, csak ritkán' : 'Nincs hozzáadott cukor'), h('div', { class: 'adat' }, [r.ido, r.suto, r.db].filter(Boolean).map(x => h('span', {}, x))), h('ul', {}, r.h.map(x => h('li', {}, x))), h('ol', {}, r.l.map(x => h('li', {}, x))), (r.megj || r.cukor === 'alacsony') && h('p', { class: 'kis' }, r.megj || 'Hozzáadott cukor nélkül is tartalmaz keményítőt vagy gyümölcscukrot, ezért anyagcsere-beteg lónak nem való.'), h('p', {}, 'Eredeti recept: ', h('a', { href: r.f[1] }, r.f[0])))));
}
$('hozzavalok').append(...CIMKEK.map(([c, n]) => h('button', { type: 'button', 'data-c': c, 'aria-pressed': 'false', onclick: () => { valaszt.has(c) ? valaszt.delete(c) : valaszt.add(c); receptek(); } }, c + ' (' + n + ')')));
$('hozzavalok').append(h('button', { type: 'button', id: 'tobb', style: 'font-weight:600;border-color:var(--btn)', onclick: () => { tobb = !tobb; receptek(); } }));
$('keres').oninput = receptek;
$('tovabbi').onclick = () => { const elso = mutat_; mutat_ += 24; receptek(true); $('receptek').children[elso]?.scrollIntoView({ block: 'center' }); };
$('torol').onclick = () => { valaszt.clear(); $('keres').value = ''; receptek(); };
$('szurmind').onclick = () => { csakCukor = false; receptek(); }; $('szuralacsony').onclick = () => { csakCukor = true; receptek(); }; receptek();

/* 3. Edzésterv: konkrét feladatok, a megadott adatok szerint szűrve */
const NAPNEV = ['Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'], TERH = ['', 'könnyű', 'közepes', 'nehéz'];
const TECHN = ['a korának megfelelő', 'kicsit fejlettebb a koránál', 'jóval fejlettebb a koránál', 'kiemelkedően fejlett'];
let valtozat = 0, beoszt = {};
const kapcs = i => new Set([...document.querySelectorAll('#' + i + ' [aria-pressed=true]')].map(b => b.dataset.e));
const adatok = () => ({ kor: parseFloat($('kor').value.replace(',', '.')), a: $('allapot').value, fit: +$('edzettseg').value, te: +$('technika').value, c: $('celod').value, gy: $('lovas').value === 'gyak', e: kapcs('eszkoz'), nap: [...kapcs('napok')].map(Number).sort() });
// Megengedett ugrásmagasság: a legszigorúbb korlát számít
function ugrasHatar(d) {
  const k = [
    d.kor < 4 ? [0, '4 év alatt a csontok és ízületek még fejlődnek'] : d.kor < 5 ? [40, '4 évesen még csak kis keresztek valók'] : d.kor < 6 ? [60, '5 évesen még alacsonyan érdemes ugrani'] : d.kor < 16 ? [100, ''] : d.kor < 20 ? [60, '16 év felett kíméljük az ízületeket'] : [0, '20 év felett már nem ajánlott'],
    [[0, 'előbb 4 hét alapozás kell'], [50, 'még csak könnyű munkában van'], [100, '']][d.fit],
    d.a === 'tulsuly' ? [0, 'a túlsúly terheli az ízületeit'] : d.a === 'ideges' ? [0, 'előbb legyen nyugodt a földön'] : [100, ''],
    d.gy ? [100, ''] : [40, 'kezdő lovasnak csak alacsony kereszt való, oktatóval']
  ];
  return k.reduce((a, b) => b[0] < a[0] ? b : a);
}
const szint = d => Math.max(0, d.fit - (d.kor < 5 || d.kor >= 16 ? 1 : 0));
const jo = (g, d, max) => d.kor >= g.kor[0] && d.kor <= g.kor[1] && d.fit >= g.fit && d.te >= (g.tech || 0) && g.kell.every(x => d.e.has(x)) && (!g.gy || d.gy) && (!g.ug || max >= g.ug) && !(d.a === 'tulsuly' && g.t === 3) && !(d.a === 'ideges' && g.t === 3);
const kitolt = (s, d, max) => s.replace(/\{m\}/g, max).replace(/\{([^{}]*\|[^{}]*)\}/g, (_, x) => x.split('|')[szint(d)]);
const percek = (g, d) => Math.round(Math.min(d.kor < 2 ? 10 : d.kor < 4 ? 15 : d.kor >= 20 ? 25 : 60, g.id === 'terlep' ? [25, 40, 60][szint(d)] : g.id === 'kezseta' ? [15, 20, 30][szint(d)] : g.p));
const gyak = id => GYAKORLATOK.find(g => g.id === id);
// Adott napra adható feladatok: heti egy ugrás, és két nehéz nap nem követi egymást
function jeloltek(nap, d, jok) {
  const mas = Object.entries(beoszt).filter(([n]) => +n !== nap), hasznalt = mas.map(([, id]) => id), szomszed = mas.filter(([n]) => Math.abs(n - nap) === 1).map(([, id]) => gyak(id));
  return jok.filter(g => !(g.t === 3 && szomszed.some(x => x.t === 3)) && !(g.ug && hasznalt.some(id => gyak(id).ug))).map(g => ({ g, h: hasznalt.includes(g.id) }));
}
function general(d, jok) {
  beoszt = {};
  d.nap.forEach((nap, i) => {
    const pont = ({ g, h: volt }) => (volt ? -20 : 0) + (g.cel.includes(d.c) ? (i % 3 === 2 ? 1 : 5) : (i % 3 === 2 ? 4 : 0)) + (d.c === 'ugras' && g.ug && i === 1 ? 6 : 0) + (d.te && (g.tech || 0) && i % 3 !== 1 ? 5 + g.tech : 0) + (d.a === 'ideges' && g.cel.includes('bizalom') ? 3 : 0) - (d.a !== 'ideges' && d.c !== 'bizalom' && d.kor >= 4 && d.e.has('lovagol') && !g.kell.includes('lovagol') ? 3 : 0) + (GYAKORLATOK.indexOf(g) * 7 + valtozat * 11 + i * 5) % 17 / 4;
    beoszt[nap] = jeloltek(nap, d, jok).sort((a, b) => pont(b) - pont(a))[0].g.id;
  });
}
function terv(uj = true) {
  const d = adatok(), cel = $('terv');
  $('technikaki').textContent = TECHN[d.te][0].toUpperCase() + TECHN[d.te].slice(1); $('technika').setAttribute('aria-valuetext', TECHN[d.te]);
  tar.set('edzes2', { kor: $('kor').value, a: d.a, fit: d.fit, te: d.te, c: d.c, l: $('lovas').value, e: [...d.e], nap: d.nap });
  const uzen = (c, s) => cel.replaceChildren(h('div', { class: 'veszely', style: 'margin-top:26px' }, h('b', {}, c), h('span', {}, s)));
  if (!(d.kor >= 0 && d.kor <= 45)) return uzen('Add meg a ló korát', 'Írj be egy számot években, például 7 vagy 0,5.');
  if (d.a === 'serult') return uzen('Most ne eddzetek', 'Sánta, beteg vagy lábadozó lóval csak az állatorvos által megadott tempóban haladj. Kérj tőle írásos tervet: hány perc lépés kézen, mikor jöhet az ügetés, és mikor kell visszamenni kontrollra.');
  if (!d.nap.length) return uzen('Válassz legalább egy napot', 'Jelöld be, melyik napokon értek rá.');
  const maxNap = d.kor < 4 ? 4 : d.fit === 0 ? 5 : 6, sok = d.nap.length > maxNap; d.nap = d.nap.slice(0, maxNap);
  const [max, ok] = ugrasHatar(d), jok = GYAKORLATOK.filter(g => jo(g, d, max));
  if (uj) general(d, jok);
  const be = d.kor >= 16 ? 15 : d.kor < 2 ? 3 : d.kor < 4 ? 5 : 10, le = d.kor < 4 ? 3 : 10;
  const szabaly = [
    d.te > 0 && d.kor < 1 && 'Technika: egyéves kor alatt nincs külön technikás feladat, most a játék és a pihenés a fontos.',
    d.te > 0 && d.kor >= 1 && 'Technika: ' + TECHN[d.te] + ', ezért ügyesebb, pontosabb feladatokat kap. Ezek kis terhelésűek. A perceket, az ugrásmagasságot és a terhelést továbbra is a valódi kora és izomzata szabja meg.',
    max ? 'Ugrás: legfeljebb ' + max + ' cm' + (ok ? ', mert ' + ok : '') + '. Hetente egyszer.' : 'Ugrás: most nincs a tervben, mert ' + ok + '.',
    d.kor < 4 ? 'Lovaglás és futószár: 4 éves korig nincs a tervben, minden feladat kézen megy, ' + (d.kor < 2 ? 10 : 15) + ' percnél nem tovább.' : !d.e.has('lovagol') ? 'Minden feladat földről megy, mert a lovat most nem lovagolod.' : d.fit === 0 ? 'Az első hetekben főleg lépés van. Négy hét után állítsd át az edzettséget, és nehezebb feladatok jönnek.' : 'Vágta: ' + (d.kor < 5 || d.kor >= 20 ? 'a kora miatt nincs a tervben.' : d.a !== 'jol' ? 'az állapota miatt nincs a tervben.' : 'szerepelhet.'),
    'Két nehéz nap sosem követi egymást' + (sok ? ', és kell pihenő is, ezért legfeljebb ' + maxNap + ' nap edzés van.' : '.'),
    d.a === 'tulsuly' && 'Túlsúly: nehéz feladat nincs. Edzés előtt az állatorvos zárja ki a patairha-gyulladást.',
    d.a === 'ideges' && 'Feszült ló: több földi feladat van. Fájdalom is lehet mögötte, nézesd meg a hátát, a fogait és a nyerget.',
    d.kor >= 16 && 'Idősebb ló: 15 perc bemelegítés és kevesebb ismétlés.',
    !d.gy && max > 0 && d.e.has('akadaly') && 'Ugrani csak oktató mellett próbáljatok.'
  ].filter(Boolean);
  const kartya = i => {
    const id = beoszt[i], g = id && gyak(id);
    if (!g) return h('article', { class: 'nap pih', id: 'nap-' + i }, h('h4', {}, NAPNEV[i]), h('p', {}, 'Pihenő: karám vagy legelő, szabad mozgás.'));
    const p = percek(g, d), mas = jeloltek(i, d, jok).filter(x => !x.h && x.g.id !== id).map(x => x.g).sort((a, b) => (b.cel.includes(d.c) + (b.tech ? .5 : 0)) - (a.cel.includes(d.c) + (a.tech ? .5 : 0)) || (GYAKORLATOK.indexOf(a) * 5 + i * 3 + valtozat * 7) % 11 - (GYAKORLATOK.indexOf(b) * 5 + i * 3 + valtozat * 7) % 11);
    return h('article', { class: 'nap', id: 'nap-' + i }, h('h4', {}, NAPNEV[i]), h('div', {},
      h('h3', {}, g.n), h('p', { class: 'adat' }, h('span', {}, 'Feladat: ' + p + ' perc'), h('span', {}, 'Összesen: ' + (be + p + le) + ' perc'), h('span', { class: 'terh t' + g.t }, TERH[g.t]), g.tech ? h('span', { class: 'terh techn' }, 'technikás') : null),
      h('ol', {}, h('li', {}, be + ' perc bemelegítés lépésben.'), g.l.map(s => h('li', {}, kitolt(s, d, max))), d.te && g.neh ? h('li', {}, h('b', {}, 'Nehezítés: '), g.neh) : null, h('li', {}, le + ' perc levezetés lépésben.')),
      g.f && h('p', {}, h('b', {}, g.f)),
      mas.length ? h('div', {}, h('p', { class: 'kis' }, 'Inkább mást? Cseréld erre:'), h('div', { class: 'chip', style: 'margin-bottom:0' }, mas.slice(0, 4).map(m => h('button', { type: 'button', onclick: () => { beoszt[i] = m.id; terv(false); $('nap-' + i).scrollIntoView({ block: 'nearest' }); } }, m.n + ' (' + (m.tech ? 'technikás' : TERH[m.t]) + ')')))) : null));
  };
  const szoveg = () => ['Heti lóedzés', ...NAPNEV.map((n, i) => { const g = beoszt[i] && gyak(beoszt[i]); return g ? n + ': ' + g.n + ' (' + percek(g, d) + ' perc)\n' + g.l.map(s => '  - ' + kitolt(s, d, max)).join('\n') + (d.te && g.neh ? '\n  - Nehezítés: ' + g.neh : '') : n + ': pihenő'; })].join('\n');
  cel.replaceChildren(
    h('div', { class: 'szabaly' }, h('h3', {}, 'Ezt vettem figyelembe'), h('ul', {}, szabaly.map(s => h('li', {}, s)))),
    h('h3', { style: 'margin:30px 0 10px;font-size:28px' }, 'Heti beosztás'),
    h('div', { class: 'sor' }, [0, 1, 2].map(v => h('button', { type: 'button', class: v === valtozat ? 'fo' : '', 'aria-pressed': String(v === valtozat), onclick: () => { valtozat = v; terv(); } }, (v + 1) + '. változat'))),
    h('div', { class: 'hetsav' }, NAPNEV.map((n, i) => { const g = beoszt[i] && gyak(beoszt[i]); return h('a', { href: '#edzes', 'aria-label': n + ': ' + (g ? g.n : 'pihenő'), onclick: ev => { ev.preventDefault(); $('nap-' + i).scrollIntoView(); } }, h('b', {}, n.slice(0, n[1] === 'z' ? 3 : n[0] === 'C' ? 2 : n[0] === 'S' ? 3 : 1)), h('i', { class: 't' + (g ? g.t : 0) }), h('span', {}, g ? g.n : 'Pihenő')); })),
    h('div', {}, NAPNEV.map((_, i) => kartya(i))),
    h('div', { class: 'veszely', style: 'margin-top:22px' }, h('b', {}, 'Azonnal állj meg, ha'), h('span', {}, 'sántít vagy rövidebben lép, tíz perc lépés után is zihál, botladozik vagy remeg, vagy meleg, duzzadt a lába.')),
    h('div', { class: 'sor', style: 'margin-top:18px' }, h('button', { type: 'button', onclick: async ev => { const b = ev.currentTarget; try { await navigator.clipboard.writeText(szoveg()); b.textContent = 'Kimásolva'; } catch { b.textContent = 'Nem sikerült másolni'; } } }, 'A hét másolása'), h('a', { class: 'gomb', href: '#foldrol' }, 'Földi munka felolvasva')),
    h('div', { class: 'kis', style: 'margin-top:16px' }, h('p', {}, 'A korhatárok és magasságok óvatos irányértékek. A ló saját fejlettségéről az állatorvos és az oktató dönt.'), h('p', {}, 'Források: ', EDZES_FORRASOK.flatMap(([n, u], i) => [i ? ', ' : '', h('a', { href: u }, n)]))));
}
{ const m = tar.get('edzes2', null); if (m) { for (const [i, v] of [['kor', m.kor], ['allapot', m.a], ['edzettseg', m.fit], ['technika', m.te], ['celod', m.c], ['lovas', m.l]]) if (v != null) $(i).value = v; document.querySelectorAll('#eszkoz button').forEach(b => nyom(b, !!m.e?.includes(b.dataset.e))); document.querySelectorAll('#napok button').forEach(b => nyom(b, !!m.nap?.includes(+b.dataset.e))); } }
$('edzesurlap').onsubmit = e => e.preventDefault();
$('edzesurlap').oninput = () => terv();
for (const i of ['eszkoz', 'napok']) $(i).onclick = e => { const b = e.target.closest('button'); if (b) { nyom(b, b.getAttribute('aria-pressed') !== 'true'); terv(); } };
terv();
$('helyzetgomb').onclick = async () => {
  const t = $('helyzet').value.trim(); if (!t) return $('helyzet').focus();
  const v = $('helyzetvalasz'), b = $('helyzetgomb'), kiv = i => $(i).selectedOptions[0].text, d = adatok(), [max, ok] = ugrasHatar(d); v.hidden = false; v.replaceChildren(h('p', {}, 'Összeállítom az ötleteket…')); b.disabled = true;
  const r = 'Magyarul, egyszerűen és tömören adsz edzésötleteket egy lótulajdonosnak. Adj három-öt konkrét feladatot percekkel és ismétlésszámmal, egy heti beosztást, és írd le, milyen jelre kell megállni. A megadott ugrásmagasság-határt soha ne lépd túl. Ha a ló technikailag fejlettebb a koránál, adj ügyesebb, pontosabb, de kis terhelésű feladatokat. 4 év alatti lónál ne adj lovaglást, futószárat vagy ugrást. Sántaság, láz, friss sérülés vagy fájdalom esetén ne adj edzéstervet, hanem küldd állatorvoshoz. Ne adj gyógyszertanácsot.';
  try { formaz(v, await kerdez(r, [{ role: 'user', content: `Kor: ${d.kor} év. Állapot: ${kiv('allapot')}. Edzettség: ${kiv('edzettseg')}. Technikai szint: ${TECHN[d.te]} (testileg és izomzatban a valódi korának megfelelő). Lovas: ${kiv('lovas')}. Cél: ${kiv('celod')}. Edzésnapok: ${d.nap.map(i => NAPNEV[i]).join(', ')}. Eszközök: ${[...d.e].join(', ') || 'nincs'}. Ugrás felső határa: ${max} cm${ok ? ' (' + ok + ')' : ''}.\n${t}` }], [], s => formaz(v, s))); }
  catch (x) { v.replaceChildren(h('p', {}, hibaSzoveg(x))); } finally { b.disabled = false; }
};

/* 4. Felolvasott földi munka */
let lecke = Math.min(tar.get('lecke', 0), LECKEK.length - 1), lepes = 0, szak = 0, megy = false, futas = 0, ido = 0, zar = null, utter = null;
const kesz = new Set(tar.get('kesz', []));
const resz = () => LECKEK[lecke].sz?.[szak] ?? LECKEK[lecke]; // szakaszos leckénél az aktuális szakasz
const feltetel = () => 'Csak akkor kezdd el, ha ' + resz().felt[0].toLowerCase() + resz().felt.slice(1);
const szakKesz = new Set(tar.get('szak', []));
const magyar = () => 'speechSynthesis' in window ? speechSynthesis.getVoices().find(v => /^hu/i.test(v.lang)) : null;
const mod = () => magyar() ? 'gep' : tts ? 'claude' : 'speechSynthesis' in window && !speechSynthesis.getVoices().length ? 'gep' : 'nema';
function hangAllapot() { $('hangallapot').textContent = mod() === 'nema' ? 'Ezen az eszközön nincs magyar felolvasóhang, ezért a lépések most csak szövegben jelennek meg. Telepíts magyar hangot a készülék beszédbeállításainál, vagy nyisd meg az oldalt másik telefonon.' : 'A képernyő maradjon bekapcsolva, különben a felolvasás megállhat.'; }
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', hangAllapot);
function mond(t) {
  const seb = +$('sebesseg').value, var_ = t.length * 85 / seb;
  const m = mod();
  if (m === 'claude') return tts.speak(t, { rate: seb }).catch(e => { if (e?.code === 'not_granted') { tts = null; hangAllapot(); } return new Promise(ok => setTimeout(ok, var_)); });
  if (m === 'nema') return new Promise(ok => setTimeout(ok, var_));
  return new Promise(ok => {
    speechSynthesis.cancel(); utter = new SpeechSynthesisUtterance(t); utter.lang = 'hu-HU'; utter.rate = seb; const v = magyar(); if (v) utter.voice = v;
    const vege = setTimeout(ok, var_ * 1.8 + 5000); utter.onend = () => { clearTimeout(vege); ok(); }; utter.onerror = () => { clearTimeout(vege); setTimeout(ok, var_); };
    speechSynthesis.speak(utter);
  });
}
const nemits = () => { try { speechSynthesis.cancel(); } catch {} try { tts?.stop(); } catch {} };
const savra = p => $('sav').firstElementChild.style.width = p + '%';
function allj(uz) { futas++; megy = false; clearInterval(ido); nemits(); zar?.release?.().catch(() => {}); zar = null; $('indit').textContent = lepes ? 'Folytatás' : 'Indítás'; $('allas').textContent = uz || ''; savra(0); }
function rajzol() {
  const l = LECKEK[lecke];
  $('leckek').replaceChildren(...LECKEK.map((x, i) => h('li', {}, h('button', { id: 'lecke-' + i, 'aria-current': i === lecke ? 'true' : null, onclick: () => { lecke = i; lepes = 0; szak = 0; tar.set('lecke', i); allj(); rajzol(); if (innerWidth <= 820) $('lejatszo').scrollIntoView(); } }, (x.plusz ? '+1. ' : (i + 1) + '. ') + x.n, h('small', {}, kesz.has(i) ? 'kész' : x.sz ? x.sz.length + ' szakasz' : x.perc + ' perc')))));
  $('lcim').textContent = l.n; $('lcel').textContent = l.cel + ' Kell hozzá: ' + l.kell;
  $('lfigy').hidden = !l.figy; $('lfigy').textContent = l.figy || ''; $('szakaszok').hidden = !l.sz;
  $('szakaszok').replaceChildren(...(l.sz || []).map((x, i) => h('button', { type: 'button', id: 'szak-' + i, 'aria-pressed': String(i === szak), onclick: () => { szak = i; lepes = 0; allj(); rajzol(); } }, (i + 1) + '. ' + x.n + (szakKesz.has(i) ? ' ✓' : ''))));
  $('felt').hidden = !l.sz; $('felt').textContent = l.sz ? feltetel() + (resz().kezi ? ' Ez a szakasz nem lép magától tovább, a segítőd nyomja a Következőt.' : '') : '';
  mutat();
}
function mutat() { const l = resz().l; $('hol').textContent = 'Lépés: ' + (lepes + 1) + ' / ' + l.length; $('mondat').textContent = l[lepes][0]; $('elozo').disabled = !lepes; $('kovi').disabled = lepes === l.length - 1; }
async function lejatsz() {
  const en = ++futas; clearInterval(ido); nemits(); megy = true; $('indit').textContent = 'Szünet';
  if (!zar && navigator.wakeLock) navigator.wakeLock.request('screen').then(z => megy ? zar = z : z.release()).catch(() => {});
  mutat(); savra(0); $('allas').textContent = 'Figyelj…';
  await mond((resz().felt && !lepes ? feltetel() + ' ' : '') + resz().l[lepes][0]);
  if (en !== futas) return;
  if (!$('auto').checked || resz().kezi) { $('allas').textContent = 'Most te jössz. Ha kész vagy, nyomd meg a Következőt.'; if (lepes === resz().l.length - 1) vege(); return; }
  const ossz = resz().l[lepes][1] * $('tempo').value * 1000, kezd = Date.now();
  ido = setInterval(() => {
    const m = ossz - (Date.now() - kezd); savra(Math.min(100, 100 - m / ossz * 100)); $('allas').textContent = 'Most te jössz, még ' + Math.max(0, Math.ceil(m / 1000)) + ' másodperc';
    if (m > 0) return; clearInterval(ido);
    if (lepes < resz().l.length - 1) { lepes++; lejatsz(); } else vege();
  }, 250);
}
function vege() {
  if (LECKEK[lecke].sz) {
    szakKesz.add(szak); tar.set('szak', [...szakKesz]); if (szak === LECKEK[lecke].sz.length - 1) { kesz.add(lecke); tar.set('kesz', [...kesz]); }
    lepes = 0; allj(szak < LECKEK[lecke].sz.length - 1 ? 'Kész a szakasz. Gyakoroljátok három külön napon, mielőtt a következőre léptek.' : 'Kész. Hagyd pihenni a lovat, ma már ne ismételjétek.'); $('indit').textContent = 'Újra'; return rajzol();
  }
  kesz.add(lecke); tar.set('kesz', [...kesz]); lepes = 0; allj('Kész a lecke. Hagyd pihenni a lovat, mielőtt folytatjátok.'); $('indit').textContent = 'Újra'; rajzol(); }
const ugras = d => { lepes = Math.max(0, Math.min(resz().l.length - 1, lepes + d)); megy ? lejatsz() : mutat(); };
$('indit').onclick = () => megy ? allj('Szünet') : lejatsz();
$('elozo').onclick = () => ugras(-1); $('kovi').onclick = () => ugras(1); $('ismet').onclick = lejatsz;
document.addEventListener('visibilitychange', () => { if (!document.hidden && megy) { zar = null; navigator.wakeLock?.request('screen').then(z => zar = z).catch(() => {}); } });

$('leckeforras').append('Források: ', ...LECKE_FORRASOK.flatMap(([n, u], i) => [i ? ', ' : '', h('a', { href: u }, n)]), '. A +1. lecke rálépős részéhez nem találtam szakmai leírást, azt óvatos, fokozatos terheléssel állítottam össze.');
rajzol(); hangAllapot(); aiAllapot(); addEventListener('hashchange', lap); lap();
if (window.claude?.use) {
  claude.use('sample').then(s => { sample = s; aiAllapot(); }).catch(() => {});
  claude.use('tts').then(t => { tts = t; hangAllapot(); }).catch(() => {});
}
}
