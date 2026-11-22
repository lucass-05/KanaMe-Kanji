/* Buscador: la lupa de la cabecera. Busca kanji y palabras por el propio kanji o por su lectura (on'yomi o
   kun'yomi, en hiragana o katakana) y abre la tarjeta del resultado elegido, que se gira tocándola. */
import { CARDS, GRADE_TAG, KINFO, JLPT, MODE } from "./data.js";
import { $, el, fillBack } from "./ui.js";

var JOYO_TAG = ["1º", "2º", "3º", "4º", "5º", "6º", "Jōyō"], JLPT_TAG = ["N5", "N4", "N3", "N2", "N1"];
var index = null;   // [{ k, word, keys: [lecturas normalizadas], tags, card }]

// katakana -> hiragana, sin paréntesis, guiones ni puntos: «た(べる)» -> «たべる», «-び» -> «び»
function norm(s) { return String(s || "").replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); }).replace(/[()\-.〜～\s]/g, "").toLowerCase(); }
function readingsOf(str) {
  var out = [];
  String(str || "").split(/[・、,;]/).forEach(function (r) {
    r = r.trim(); if (!r) return;
    out.push(norm(r));
    var stem = r.split("(")[0]; if (stem !== r) out.push(norm(stem));   // también la raíz sin okurigana: «た»
  });
  return out.filter(Boolean);
}
function buildIndex() {
  index = [];
  var joyo = {}, jlpt = {};
  (window.KANJI_DATA || []).forEach(function (g, gi) { g.forEach(function (r) { joyo[r[0]] = gi; }); });
  if (JLPT) JLPT.levels.forEach(function (L, li) { Array.from(L.k).forEach(function (k) { jlpt[k] = li; }); L.w.forEach(function (w) { if (jlpt[w[0]] == null) jlpt[w[0]] = li; }); });
  var tags = function (k) { var t = []; if (joyo[k] != null) t.push(JOYO_TAG[joyo[k]]); if (jlpt[k] != null) t.push(JLPT_TAG[jlpt[k]]); return t; };
  // la tarjeta del modo actual si existe; si no, una equivalente con la etiqueta del otro modo
  var cardFor = function (k, base) {
    if (CARDS[k]) return CARDS[k];
    var c = Object.assign({}, base); c.tagText = (MODE === "jlpt" ? (joyo[k] != null ? JOYO_TAG[joyo[k]] : "") : (jlpt[k] != null ? JLPT_TAG[jlpt[k]] : "")); return c;
  };
  Object.keys(KINFO).forEach(function (k) {
    var i = KINFO[k];
    index.push({ k: k, word: false, keys: readingsOf(i.on).concat(readingsOf(i.kun)), read: [i.on, i.kun].filter(Boolean).join(" · "), sig: i.sig, tags: tags(k), card: cardFor(k, { k: k, on: i.on, kun: i.kun, sig: i.sig, pal: i.pal }) });
  });
  if (JLPT) JLPT.levels.forEach(function (L) {
    L.w.forEach(function (w) {
      var ks = Array.from(w[0]).filter(function (ch, n, a) { return KINFO[ch] && a.indexOf(ch) === n; });
      index.push({ k: w[0], word: true, keys: readingsOf(w[1]), read: w[1], sig: w[2], tags: tags(w[0]), card: cardFor(w[0], { k: w[0], word: true, read: w[1], sig: w[2], ks: ks }) });
    });
  });
}

function search(q) {
  q = q.trim(); if (!q) return [];
  var nq = norm(q), hasKanji = /[㐀-鿿豈-﫿]/.test(q), res = [];
  index.forEach(function (it) {
    var score = -1;
    if (hasKanji) {
      if (it.k === q) score = 0;
      else if (it.k.indexOf(q) >= 0) score = it.word ? 3 : 2;
    } else if (nq) {
      for (var i = 0; i < it.keys.length; i++) {
        var key = it.keys[i];
        if (key === nq) { score = Math.max(score, it.word ? 4 : 5); }
        else if (key.indexOf(nq) === 0) { score = Math.max(score, it.word ? 1 : 2); }
      }
      if (score >= 0) score = 6 - score;   // menor = mejor: exactas primero, kanji antes que palabras
    }
    if (score >= 0) res.push({ it: it, s: score });
  });
  res.sort(function (a, b) { return a.s - b.s || a.it.k.length - b.it.k.length; });
  return res.slice(0, 80).map(function (r) { return r.it; });
}

function render() {
  var q = $("searchInput").value, list = $("searchResults");
  list.innerHTML = "";
  if (!q.trim()) { list.appendChild(el("p", "note", "Escribe un kanji (日) o una lectura en hiragana o katakana: にち, ひ, ニチ, たべる…")); return; }
  var res = search(q);
  if (!res.length) { list.appendChild(el("p", "note", "No hay resultados para «" + q.trim() + "».")); return; }
  res.forEach(function (it) {
    var b = el("button", "search-row" + (it.word ? " is-word" : ""));
    b.appendChild(el("span", "sr-k", it.k));
    var info = el("span", "sr-info");
    info.appendChild(el("span", "sr-read", it.read));
    info.appendChild(el("span", "sr-sig", it.sig));
    b.appendChild(info);
    if (it.tags.length) b.appendChild(el("span", "sr-tag", it.tags.join(" · ")));
    b.onclick = function () { openCard(it.card); };
    list.appendChild(b);
  });
}

// La tarjeta del resultado: por delante el kanji o la palabra; al tocarla, el reverso completo
function openCard(c) {
  var box = $("searchCard"); box.innerHTML = "";
  var wrap = el("div", "card-wrap"), card = el("div", "card");
  var front = el("div", "face face-front"), back = el("div", "face face-back");
  front.appendChild(el("div", "tag", c.tagText != null ? c.tagText : GRADE_TAG[c.grade]));
  var big = el("div", "kanji-big" + (c.word ? " is-word" : ""), c.k), len = Array.from(c.k).length;
  if (c.word && len > 1) big.style.fontSize = len <= 2 ? "clamp(78px, 26vw, 112px)" : len === 3 ? "clamp(60px, 20vw, 88px)" : len === 4 ? "clamp(48px, 16vw, 70px)" : "clamp(32px, " + Math.floor(60 / len) + "vw, " + Math.floor(280 / len) + "px)";
  front.appendChild(big);
  front.appendChild(el("div", "hint", "Toca para ver la respuesta"));
  fillBack(c, back);
  if (c.tagText != null) back.firstChild.textContent = c.tagText;
  card.appendChild(front); card.appendChild(back); wrap.appendChild(card); box.appendChild(wrap);
  card.onclick = function () { card.classList.toggle("flipped"); };
  $("searchCardSheet").classList.add("open");
}

export function init() {
  $("searchBtn").onclick = function () {
    if (!index) buildIndex();
    $("searchSheet").classList.add("open");
    render();
    setTimeout(function () { $("searchInput").focus(); }, 60);
  };
  $("searchInput").addEventListener("input", render);
  // que el teclado no gire la tarjeta de detrás mientras se escribe
  ["keydown", "keyup"].forEach(function (t) { $("searchInput").addEventListener(t, function (e) { e.stopPropagation(); if (t === "keydown" && e.key === "Escape") $("searchSheet").classList.remove("open"); }); });
  $("searchClose").onclick = function () { $("searchSheet").classList.remove("open"); };
  $("searchSheet").addEventListener("click", function (e) { if (e.target === $("searchSheet")) $("searchSheet").classList.remove("open"); });
  $("searchCardClose").onclick = function () { $("searchCardSheet").classList.remove("open"); };
  $("searchCardSheet").addEventListener("click", function (e) { if (e.target === $("searchCardSheet")) $("searchCardSheet").classList.remove("open"); });
}
