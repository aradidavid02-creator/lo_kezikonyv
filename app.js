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
  if (m.pu > 50) riaszt.push('a pulzusa ' + m.pu); if (m.le > 30) { t.add('nehezleg'); riaszt.push('a légzésszáma ' + m.le); }
  for (const id of t) if (TUNETEK[id].piros) riaszt.push(TUNETEK[id].n.toLowerCase());
  const lista = BETEGSEGEK.map(b => { let p = 0, mind = 0; const e = []; for (const [k, s] of Object.entries(b.s)) { mind += s; if (t.has(k)) { p += s; e.push(k); } } return { b, p: p / Math.sqrt(mind), nyers: p, e }; }).filter(x => x.nyers >= 3).sort((a, b) => b.p - a.p).slice(0, 3);
  return { t, riaszt: [...new Set(riaszt)], lista };
}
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
$('urlap').onsubmit = async e => {
  e.preventDefault();
  const szoveg = $('tunet').value.trim(), m = { ho: szam('homerseklet'), pu: szam('pulzus'), le: szam('legzes') }, valasztott = [...jel].map(k => TUNETEK[k].n);
  const meres = [m.ho != null && 'hőmérséklet ' + m.ho + ' °C', m.pu != null && 'pulzus ' + m.pu, m.le != null && 'légzés ' + m.le].filter(Boolean).join(', ');
  if (!szoveg && !valasztott.length && !kepek.length && !meres) { aiAllapot('Írj le egy tünetet, válassz a listából, vagy adj hozzá képet.'); $('tunet').focus(); return; }
  const eset = esetSzam, uj = kepek; eddig += '\n' + szoveg;
  const teljes = [szoveg, valasztott.length && 'Bejelölt tünetek: ' + valasztott.join('; '), meres && 'Mért értékek: ' + meres].filter(Boolean).join('\n') || 'Nézd meg a képet, mi lehet a baj?';
  $('chat').append(h('div', { class: 'en' }, uj.length ? h('div', { class: 'kepek' }, uj.map(kepElem)) : null, ...teljes.split('\n').map(s => h('p', {}, s))));
  const r = ertekel(eddig, jel, m), o = h('div', { class: 'o' });
  if (r.riaszt.length) o.append(h('div', { class: 'veszely' }, h('b', {}, 'Hívd most az állatorvost'), h('span', {}, 'Figyelmeztető jel: ' + r.riaszt.join('; ') + '.')));
  const ai = vanAI(), aiHely = h('div', { style: 'display:grid;gap:10px' });
  if (ai) { aiHely.append(h('p', {}, uj.length ? 'Nézem a képet és a tüneteket…' : 'Átgondolom a tüneteket…')); o.append(aiHely); }
  if (r.lista.length) o.append(h('b', {}, ai ? 'A tünetlista szerint ezek jöhetnek szóba' : 'Ezek jöhetnek szóba'), ...r.lista.map((x, i) => talalat(x, !ai && i === 0)));
  else if (!ai && (szoveg || valasztott.length)) o.append(h('p', {}, 'Ebből még nem tudok betegségre következtetni. Írj több részletet, vagy jelölj be tüneteket a listából: mióta tart, eszik-e, sántít-e, lázas-e?'));
  if (!ai && uj.length) o.append(h('p', {}, 'A képet itt csak bekapcsolt képelemzéssel tudom értékelni. Addig írd le szövegben, mit látsz rajta.'));
  $('chat').append(o); o.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  $('tunet').value = ''; kepek = []; elonezet(); $('ujra').hidden = false; $('kuld').textContent = 'Küldés'; $('tunetlista').open = false; aiAllapot();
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
  $('aiallapot').textContent = hiba || (vanAI() ? 'A szöveget és a képeket a Claude értékeli. Kérdezhetsz tovább is.' : 'Most a beépített tünetlista válaszol.');
  $('kulcsdoboz').hidden = !!sample || !window.LO_KULCS || !!window.LO_KULCS.get();
  $('aiterv').style.display = vanAI() ? 'grid' : 'none'; $('aiterv').hidden = !vanAI();
}
$('kulcsment').onclick = () => { const k = $('apikulcs').value.trim(); if (!k) return; window.LO_KULCS.set(k); $('apikulcs').value = ''; aiAllapot(); };
function hivas() { const v = $('orvos').value.trim(); $('hivas').hidden = !/\d{6}/.test(v.replace(/\D/g, '')); $('hivas').href = 'tel:' + v.replace(/[^\d+]/g, ''); $('hivas').textContent = 'Hívás: ' + v; }
$('orvos').value = tar.get('orvos', ''); $('orvos').oninput = () => { tar.set('orvos', $('orvos').value); hivas(); }; hivas();

/* 2. Sütemények */
const valaszt = new Set(); let csakCukor = false, tobb = false;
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
function receptek() {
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
  $('receptek').replaceChildren(...lista.map(({ r }) => h('article', {}, h('h3', {}, r.n), h('span', { class: 'cimke' + (r.cukor === 'magas' ? ' m' : '') }, r.cukor === 'magas' ? 'Cukros, csak ritkán' : 'Nincs hozzáadott cukor'), h('div', { class: 'adat' }, [r.ido, r.suto, r.db].filter(Boolean).map(x => h('span', {}, x))), h('ul', {}, r.h.map(x => h('li', {}, x))), h('ol', {}, r.l.map(x => h('li', {}, x))), (r.megj || r.cukor === 'alacsony') && h('p', { class: 'kis' }, r.megj || 'Hozzáadott cukor nélkül is tartalmaz keményítőt vagy gyümölcscukrot, ezért anyagcsere-beteg lónak nem való.'), h('p', {}, 'Eredeti recept: ', h('a', { href: r.f[1] }, r.f[0])))));
}
$('hozzavalok').append(...CIMKEK.map(([c, n]) => h('button', { type: 'button', 'data-c': c, 'aria-pressed': 'false', onclick: () => { valaszt.has(c) ? valaszt.delete(c) : valaszt.add(c); receptek(); } }, c + ' (' + n + ')')));
$('hozzavalok').append(h('button', { type: 'button', id: 'tobb', style: 'font-weight:600;border-color:var(--btn)', onclick: () => { tobb = !tobb; receptek(); } }));
$('keres').oninput = receptek;
$('torol').onclick = () => { valaszt.clear(); $('keres').value = ''; receptek(); };
$('szurmind').onclick = () => { csakCukor = false; receptek(); }; $('szuralacsony').onclick = () => { csakCukor = true; receptek(); }; receptek();

/* 3. Edzésterv: [lépés, ügetés, vágta] perc alkalmanként, hat hétre */
const TERHELES = {
  pihent: [[20, 0, 0], [35, 0, 0], [40, 4, 0], [40, 8, 0], [40, 10, 2], [40, 12, 4]],
  fitt: [[25, 12, 4], [25, 15, 5], [25, 17, 6], [25, 12, 4], [25, 18, 7], [25, 20, 8]],
  tulsuly: [[20, 0, 0], [30, 0, 0], [35, 3, 0], [40, 5, 0], [40, 8, 0], [40, 10, 0]],
  ideges: [[20, 0, 0], [25, 2, 0], [25, 5, 0], [30, 6, 0], [30, 8, 0], [30, 10, 2]],
  fiatal: [[10, 0, 0], [10, 0, 0], [12, 0, 0], [15, 0, 0], [15, 0, 0], [15, 2, 0]],
  idos: [[15, 0, 0], [20, 0, 0], [25, 2, 0], [25, 4, 0], [30, 6, 0], [30, 8, 0]]
};
const MUNKA = {
  terep: ['Terepséta', 'Egyenletes tempó, változó talaj. Végig tudjon a ló nyugodtan lélegezni.', 'terep'],
  domb: ['Emelkedő', 'Lépésben fel, rövid szünet, lassan le. Négy–hat ismétléssel kezdd.', 'domb'],
  rud: ['Rúdmunka', 'Négy földre tett rúd lépésben, kb. 80–90 cm távolságra. A ló lépéséhez igazítsd.', 'rud'],
  atmenet: ['Átmenetek', 'Tízlépésenként állj és indulj. Erősíti a hátat és a figyelmet.', ''],
  iv: ['Ívek és nyolcasok', 'Nagy, legalább 15 méteres ívek, mindkét kézre ugyanannyi.', ''],
  fold: ['Földi munka', 'Vezetés, hátraléptetés, a far elléptetése. A Földről fejezet felolvassa.', ''],
  targy: ['Szokatlan tárgyak', 'Ponyva, bója, zacskó távolról, amíg a ló nyugodt.', ''],
  nyujt: ['Répás nyújtás', 'Répával csald a fejét a válláig és a lábai közé, oldalanként ötször, munka után.', '']
};
const CELOK = { kondi: ['terep', 'atmenet', 'domb', 'iv', 'fold'], izom: ['rud', 'domb', 'atmenet', 'terep', 'iv'], hajlek: ['iv', 'nyujt', 'rud', 'fold', 'atmenet'], bizalom: ['fold', 'targy', 'terep', 'atmenet', 'nyujt'] };
const NAPOK = { 2: [1, 4], 3: [0, 2, 5], 4: [0, 2, 4, 5], 5: [0, 1, 3, 4, 5] }, NAPNEV = ['Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'];
let het = 0;
const eszk = () => new Set([...document.querySelectorAll('#eszkoz [aria-pressed=true]')].map(b => b.dataset.e));
function terv() {
  const a = $('allapot').value, k = $('kor').value, c = $('celod').value, n = +$('napszam').value, e = eszk();
  tar.set('edzes', { a, k, c, n, e: [...e] });
  if (a === 'serult') return $('terv').replaceChildren(h('div', { class: 'veszely', style: 'margin-top:26px' }, h('b', {}, 'Most ne eddzetek'), h('span', {}, 'Sánta, beteg vagy lábadozó lóval csak az állatorvos által megadott tempóban haladj. Kérj tőle írásos tervet: hány perc lépés kézen, mikor jöhet az ügetés, és mikor kell visszamenni kontrollra.')));
  const lov = e.has('lovagol') && k !== 'fiatal', kulcs = k === 'fiatal' ? 'fiatal' : k === 'idos' && a !== 'tulsuly' ? 'idos' : a;
  const w = TERHELES[kulcs].map(x => lov || kulcs === 'fiatal' ? x : [x[0], Math.min(x[1], 8), 0]), max = Math.max(...w.map(x => x[0] + x[1] + x[2]));
  let pool = CELOK[c].filter(m => !MUNKA[m][2] || e.has(MUNKA[m][2]));
  if (a === 'ideges') pool = [...new Set(['fold', 'targy', ...pool])];
  if (k === 'fiatal') pool = ['fold', 'targy', ...(e.has('terep') ? ['terep'] : [])];
  if (kulcs === 'pihent' && het === 0) pool = pool.filter(m => m !== 'domb' && m !== 'rud');
  const [l, u, v] = w[het], sz = p => [p[0] + ' perc lépés', p[1] && p[1] + ' perc ügetés', p[2] && p[2] + ' perc vágta'].filter(Boolean).join(', ');
  const napok = NAPNEV.map((nev, i) => { const j = NAPOK[n].indexOf(i); if (j < 0) return [nev, 'Pihenő', 'Karám vagy legelő, szabad mozgás.']; const m = MUNKA[pool[(j + het) % pool.length]]; return [nev, m[0] + ', ' + sz([l, u, v]), m[1]]; });
  const jegy = [lov ? 'Az első és az utolsó tíz perc mindig nyugodt lépés legyen.' : 'Minden munka kézről, vezetve történik.', kulcs === 'pihent' && 'Az első héten kézen vezesd a lovat, lovagolni a másodiktól kezdj.', a === 'tulsuly' && 'Előtte zárja ki az állatorvos a patairha-gyulladást. Edzés mellé szénamérés és abrak nélküli etetés kell.', k === 'idos' && 'Hosszabb bemelegítés, puha talaj. Reggeli merevségnél kérdezd meg az állatorvost az ízületeiről.', k === 'fiatal' && 'Csontjai még nőnek: ne lovagold oktató nélkül, és kerüld a szűk köröket futószáron.', a === 'ideges' && 'Ijedősség mögött fájdalom is lehet: nézesd meg a hátát, a fogait és a nyerget.'].filter(Boolean);
  const szovegesen = () => ['Edzésterv, ' + (het + 1) + '. hét', ...napok.map(x => x[0] + ': ' + x[1])].join('\n');
  $('terv').replaceChildren(
    h('h3', { style: 'margin-top:32px' }, 'Percek egy alkalommal, hétről hétre'),
    h('div', { class: 'hetek' }, w.map((x, i) => h('button', { class: 'het', type: 'button', id: 'het-' + i, 'aria-pressed': String(i === het), 'aria-label': (i + 1) + '. hét: ' + sz(x), onclick: () => { het = i; terv(); $('het-' + i).focus(); } }, (i + 1) + '. hét', h('i', {}, h('span', { class: 'l', style: 'width:' + x[0] / max * 100 + '%' }, x[0] + ' lépés'), x[1] ? h('span', { class: 'u', style: 'width:' + x[1] / max * 100 + '%', title: x[1] + ' perc ügetés' }, x[1] >= 8 ? x[1] + (innerWidth > 700 ? ' ügetés' : '') : x[1]) : null, x[2] ? h('span', { class: 'v', style: 'width:' + x[2] / max * 100 + '%', title: x[2] + ' perc vágta' }, x[2]) : null)))),
    h('p', { class: 'kis' }, 'Sárga: lépés, piros: ügetés, fekete: vágta.'),
    h('h3', { style: 'margin-top:28px' }, (het + 1) + '. hét napról napra'),
    h('div', { class: 'napok' }, napok.map(x => h('div', {}, h('b', {}, x[0]), h('div', { style: 'display:block;border:0;padding:0' }, h('b', {}, x[1]), h('p', {}, x[2]))))),
    h('div', { class: 'ket' }, h('div', {}, h('h3', {}, 'Erre figyelj'), h('ul', { style: 'margin-top:8px' }, jegy.map(x => h('li', {}, x)))), h('div', {}, h('h3', {}, 'Azonnal állj meg, ha'), h('ul', { style: 'margin-top:8px' }, ['sántít vagy rövidebben lép', 'tíz perc lépés után is zihál', 'botladozik, remeg vagy nagyon izzad', 'meleg vagy duzzadt a lába'].map(x => h('li', {}, x))))),
    h('div', { class: 'sor', style: 'margin-top:18px' }, h('button', { type: 'button', onclick: async ev => { const b = ev.currentTarget; try { await navigator.clipboard.writeText(szovegesen()); b.textContent = 'Kimásolva'; } catch { b.textContent = 'Nem sikerült másolni'; } } }, 'A hét másolása'), h('a', { class: 'gomb', href: '#foldrol' }, 'Földi munka felolvasva')),
    h('p', { class: 'kis', style: 'margin-top:14px' }, 'A pihenő utáni felépítés a ', h('a', { href: 'https://horseandcountry.tv/horse-fitness-guide-bringing-a-horse-back-to-work' }, 'Horse & Country tízhetes programján'), ' alapul, óvatosabb percekkel. A többi terv általános irányelv, igazítsd a lovadhoz.'));
}
{ const m = tar.get('edzes', null); if (m) { for (const [i, v] of [['allapot', m.a], ['kor', m.k], ['celod', m.c], ['napszam', m.n]]) if (v != null) $(i).value = v; document.querySelectorAll('#eszkoz button').forEach(b => nyom(b, !!m.e?.includes(b.dataset.e))); } }
$('edzesurlap').onsubmit = e => e.preventDefault();
$('edzesurlap').onchange = terv;
$('eszkoz').onclick = e => { const b = e.target.closest('button'); if (b) { nyom(b, b.getAttribute('aria-pressed') !== 'true'); terv(); } };
terv();
$('helyzetgomb').onclick = async () => {
  const t = $('helyzet').value.trim(); if (!t) return $('helyzet').focus();
  const v = $('helyzetvalasz'), b = $('helyzetgomb'), kiv = i => $(i).selectedOptions[0].text; v.hidden = false; v.replaceChildren(h('p', {}, 'Összeállítom az ötleteket…')); b.disabled = true;
  const r = 'Magyarul, egyszerűen és tömören adsz edzésötleteket egy lótulajdonosnak. Adj három-öt konkrét gyakorlatot percekkel, egy heti beosztást, és írd le, milyen jelre kell megállni. Sántaság, láz, friss sérülés vagy fájdalom esetén ne adj edzéstervet, hanem küldd állatorvoshoz. Ne adj gyógyszertanácsot.';
  try { formaz(v, await kerdez(r, [{ role: 'user', content: `Helyzet: ${kiv('allapot')}. Kor: ${kiv('kor')}. Cél: ${kiv('celod')}. Heti ${$('napszam').value} nap. Eszközök: ${[...eszk()].join(', ') || 'nincs'}.\n${t}` }], [], s => formaz(v, s))); }
  catch (x) { v.replaceChildren(h('p', {}, hibaSzoveg(x))); } finally { b.disabled = false; }
};

/* 4. Felolvasott földi munka */
let lecke = Math.min(tar.get('lecke', 0), LECKEK.length - 1), lepes = 0, megy = false, futas = 0, ido = 0, zar = null, utter = null;
const kesz = new Set(tar.get('kesz', []));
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
  $('leckek').replaceChildren(...LECKEK.map((x, i) => h('li', {}, h('button', { id: 'lecke-' + i, 'aria-current': i === lecke ? 'true' : null, onclick: () => { lecke = i; lepes = 0; tar.set('lecke', i); allj(); rajzol(); if (innerWidth <= 820) $('lejatszo').scrollIntoView(); } }, (i + 1) + '. ' + x.n, h('small', {}, kesz.has(i) ? 'kész' : x.perc + ' perc')))));
  $('lcim').textContent = l.n; $('lcel').textContent = l.cel + ' Kell hozzá: ' + l.kell; mutat();
}
function mutat() { const l = LECKEK[lecke].l; $('hol').textContent = 'Lépés: ' + (lepes + 1) + ' / ' + l.length; $('mondat').textContent = l[lepes][0]; $('elozo').disabled = !lepes; $('kovi').disabled = lepes === l.length - 1; }
async function lejatsz() {
  const en = ++futas; clearInterval(ido); nemits(); megy = true; $('indit').textContent = 'Szünet';
  if (!zar && navigator.wakeLock) navigator.wakeLock.request('screen').then(z => megy ? zar = z : z.release()).catch(() => {});
  mutat(); savra(0); $('allas').textContent = 'Figyelj…';
  await mond(LECKEK[lecke].l[lepes][0]);
  if (en !== futas) return;
  if (!$('auto').checked) { $('allas').textContent = 'Most te jössz. Ha kész vagy, nyomd meg a Következőt.'; if (lepes === LECKEK[lecke].l.length - 1) vege(); return; }
  const ossz = LECKEK[lecke].l[lepes][1] * $('tempo').value * 1000, kezd = Date.now();
  ido = setInterval(() => {
    const m = ossz - (Date.now() - kezd); savra(Math.min(100, 100 - m / ossz * 100)); $('allas').textContent = 'Most te jössz, még ' + Math.max(0, Math.ceil(m / 1000)) + ' másodperc';
    if (m > 0) return; clearInterval(ido);
    if (lepes < LECKEK[lecke].l.length - 1) { lepes++; lejatsz(); } else vege();
  }, 250);
}
function vege() { kesz.add(lecke); tar.set('kesz', [...kesz]); lepes = 0; allj('Kész a lecke. Hagyd pihenni a lovat, mielőtt folytatjátok.'); $('indit').textContent = 'Újra'; rajzol(); }
const ugras = d => { lepes = Math.max(0, Math.min(LECKEK[lecke].l.length - 1, lepes + d)); megy ? lejatsz() : mutat(); };
$('indit').onclick = () => megy ? allj('Szünet') : lejatsz();
$('elozo').onclick = () => ugras(-1); $('kovi').onclick = () => ugras(1); $('ismet').onclick = lejatsz;
document.addEventListener('visibilitychange', () => { if (!document.hidden && megy) { zar = null; navigator.wakeLock?.request('screen').then(z => zar = z).catch(() => {}); } });

rajzol(); hangAllapot(); aiAllapot(); addEventListener('hashchange', lap); lap();
if (window.claude?.use) {
  claude.use('sample').then(s => { sample = s; aiAllapot(); }).catch(() => {});
  claude.use('tts').then(t => { tts = t; hangAllapot(); }).catch(() => {});
}
}
