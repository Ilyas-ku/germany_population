/* German atlas – Zensus 2022 map */
(() => {
  "use strict";
  const IND = window.INDICATORS, GROUPS = window.GROUPS, STR = window.STR;
  const IND_BY = Object.fromEntries(IND.map((d) => [d.k, d]));
  const LEVELS = ["hex", "gem", "krs", "lan"];
  const AUTO_SWITCH_ZOOM = 8;
  // magma-like sequential ramp; diverging rose (decline) – grey – teal (growth)
  const SEQ = ["#2a1450", "#4b1a78", "#722483", "#9a2f7f", "#c23e70", "#e3595c", "#f6834c", "#fcb25a", "#fbe38f"];
  const DIV = ["#c2304f", "#d9616f", "#e4919a", "#d6bfc3", "#8b9099", "#b5d6d1", "#7fc0b6", "#43a196", "#1f7a70"];
  const NODATA = "#262a33";
  const FILL_OPACITY = 0.92;

  // ------------------------------------------------------------ state
  const hp = new URLSearchParams(location.hash.slice(1));
  const state = {
    lang: hp.get("lang") === "de" || (!hp.get("lang") && (navigator.language || "").startsWith("de")) ? "de" : "en",
    lens: IND_BY[hp.get("lens")] ? hp.get("lens") : "density",
    level: ["auto", ...LEVELS].includes(hp.get("lvl")) ? hp.get("lvl") : "auto",
    sel: null, // {lvl, id}
    hoverBin: null,
  };
  if (hp.get("sel")) {
    const [l, id] = hp.get("sel").split(":");
    if (LEVELS.includes(l) && id) state.sel = { lvl: l, id };
  }
  const D = {}; // level data
  const geo = {}; // geojson per level
  const geoLoading = {};
  let map, de;

  const T = () => STR[state.lang];
  const label = (ind) => ind[state.lang];
  const desc = (ind) => (state.lang === "de" ? ind.dde : ind.den);
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ------------------------------------------------------------ formatting
  const nf = (d) => new Intl.NumberFormat(state.lang === "de" ? "de-DE" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  function fmt(k, v, short) {
    if (v === null || v === undefined || Number.isNaN(v)) return "–";
    const ind = IND_BY[k], de_ = state.lang === "de";
    const unit = ind.unit ? ind.unit[state.lang] : "";
    switch (ind.fmt) {
      case "int": return nf(0).format(v) + (short ? "" : unit);
      case "pct": return nf(1).format(v) + (de_ ? " %" : "%");
      case "chg": return (v > 0 ? "+" : v < 0 ? "−" : "") + nf(1).format(Math.abs(v)) + (de_ ? " %" : "%");
      case "num1": return nf(1).format(v) + (short ? "" : unit);
      case "num2": return nf(2).format(v) + (short ? "" : unit);
      case "eur": return de_ ? nf(2).format(v) + " €" : "€" + nf(2).format(v);
      case "dens": return nf(0).format(v) + (short ? "" : "/km²");
      case "m2": return nf(1).format(v) + " m²";
      case "yrs": return nf(1).format(v) + (short ? "" : de_ ? " Jahre" : " years");
    }
    return String(v);
  }
  const fmtInt = (v) => nf(0).format(v);

  // ------------------------------------------------------------ data access
  function val(lvl, i, k) { const L = D[lvl]; return L.rows[i][L.ci[k]]; }
  function idx(lvl, id) { return D[lvl] ? D[lvl].index.get(id) : undefined; }
  function nameOf(lvl, i) { return D[lvl].names[i]; }
  function deVal(k) { return de.rows[0][de.ci[k]]; }
  function norm(s) { return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss"); }

  async function loadValues(lvl) {
    const r = await fetch(`data/values-${lvl}.json`);
    const L = await r.json();
    L.ci = Object.fromEntries(L.cols.map((c, i) => [c, i]));
    L.index = new Map(L.ids.map((id, i) => [String(id), i]));
    L.ids = L.ids.map(String);
    return L;
  }

  function loadGeo(lvl) {
    if (geoLoading[lvl]) return geoLoading[lvl];
    geoLoading[lvl] = fetch(`data/${lvl}.geojson`).then((r) => r.json()).then((g) => {
      const L = D[lvl];
      for (const f of g.features) {
        const i = L.index.get(String(f.properties.id));
        if (i === undefined) continue;
        const row = L.rows[i];
        for (let c = 0; c < L.cols.length; c++) if (row[c] !== null) f.properties[L.cols[c]] = row[c];
        f.properties.n = L.names[i];
      }
      geo[lvl] = g;
      if (map.getSource(lvl)) map.getSource(lvl).setData(g);
      return g;
    });
    return geoLoading[lvl];
  }

  // ------------------------------------------------------------ scales
  const scaleCache = new Map();
  function quantile(sorted, q) {
    if (!sorted.length) return 0;
    const p = (sorted.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (p - lo);
  }
  function values(lvl, k) {
    const L = D[lvl], c = L.ci[k], out = [];
    for (const r of L.rows) if (r[c] !== null) out.push(r[c]);
    return out;
  }
  function scale(lvl, k) {
    const key = lvl + "|" + k;
    if (scaleCache.has(key)) return scaleCache.get(key);
    const ind = IND_BY[k];
    const vs = values(lvl, k).sort((a, b) => a - b);
    let s;
    if (ind.log) {
      const pos = vs.filter((v) => v > 0);
      const lo = Math.max(quantile(pos, 0.02), 0.5), hi = Math.max(quantile(pos, 0.99), lo * 10);
      s = { log: true, lo, hi, t: (v) => (Math.log(Math.max(v, 0.01)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) };
    } else if (ind.scheme === "div") {
      const m = Math.max(Math.abs(quantile(vs, 0.03)), Math.abs(quantile(vs, 0.97)), 1);
      s = { div: true, lo: -m, hi: m, t: (v) => (v + m) / (2 * m) };
    } else {
      let lo = quantile(vs, 0.02), hi = quantile(vs, 0.98);
      if (hi - lo < 1e-9) hi = lo + 1;
      s = { lo, hi, t: (v) => (v - lo) / (hi - lo) };
    }
    s.ramp = ind.scheme === "div" ? DIV : SEQ;
    s.inv = (t) => s.log ? Math.exp(Math.log(s.lo) + t * (Math.log(s.hi) - Math.log(s.lo))) : s.lo + t * (s.hi - s.lo);
    scaleCache.set(key, s);
    return s;
  }
  function hex2rgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  function colorAt(ramp, t) {
    t = Math.min(1, Math.max(0, t));
    const p = t * (ramp.length - 1), i = Math.min(Math.floor(p), ramp.length - 2), f = p - i;
    const a = hex2rgb(ramp[i]), b = hex2rgb(ramp[i + 1]);
    return `rgb(${a.map((x, j) => Math.round(x + (b[j] - x) * f)).join(",")})`;
  }
  function colorFor(lvl, k, v) {
    if (v === null || v === undefined) return NODATA;
    const s = scale(lvl, k);
    return colorAt(s.ramp, s.t(v));
  }
  function colorExpr(lvl, k) {
    const s = scale(lvl, k);
    const stops = [];
    s.ramp.forEach((c, i) => {
      const t = i / (s.ramp.length - 1);
      stops.push(s.log ? Math.log(s.inv(t)) : s.inv(t), c);
    });
    const input = s.log ? ["ln", ["max", ["get", k], 0.01]] : ["get", k];
    return ["case", ["==", ["typeof", ["get", k]], "number"], ["interpolate", ["linear"], input, ...stops], NODATA];
  }

  // ------------------------------------------------------------ level logic
  function visibleLevel() {
    if (state.level !== "auto") return state.level;
    return map && map.getZoom() >= AUTO_SWITCH_ZOOM ? "gem" : "hex";
  }

  function applyLayers() {
    if (!map || !map.getLayer("hex-fill")) return;
    const auto = state.level === "auto";
    for (const lvl of LEVELS) {
      let vis = state.level === lvl || (auto && (lvl === "hex" || lvl === "gem"));
      const fill = `${lvl}-fill`;
      map.setLayoutProperty(fill, "visibility", vis ? "visible" : "none");
      map.setLayoutProperty(`${lvl}-edge`, "visibility", vis ? "visible" : "none");
      map.setLayoutProperty(`${lvl}-sel`, "visibility", vis ? "visible" : "none");
      map.setLayoutProperty(`${lvl}-hover`, "visibility", vis ? "visible" : "none");
      const minz = auto && lvl === "gem" ? AUTO_SWITCH_ZOOM : 0, maxz = auto && lvl === "hex" ? AUTO_SWITCH_ZOOM : 24;
      for (const suf of ["fill", "edge", "sel", "hover"]) map.setLayerZoomRange(`${lvl}-${suf}`, minz, maxz);
      if (vis && D[lvl]) {
        map.setPaintProperty(fill, "fill-color", colorExpr(lvl, state.lens));
        map.setPaintProperty(fill, "fill-opacity", opacityExpr(lvl));
      }
    }
    map.setLayoutProperty("krs-border", "visibility", visibleLevel() === "gem" || state.level === "krs" ? "visible" : "none");
    if (state.level === "gem" || (auto && map.getZoom() >= AUTO_SWITCH_ZOOM - 0.6)) loadGeo("gem");
  }

  function opacityExpr(lvl) {
    const base = FILL_OPACITY;
    if (!state.hoverBin || state.hoverBin.lvl !== lvl) return base;
    const k = state.lens, [a, b] = state.hoverBin.range;
    return ["case", ["all", ["==", ["typeof", ["get", k]], "number"], [">=", ["get", k], a], ["<", ["get", k], b]], 1, 0.1];
  }

  function setSelFilters() {
    for (const lvl of LEVELS) {
      if (!map.getLayer(`${lvl}-sel`)) continue;
      const id = state.sel && state.sel.lvl === lvl ? state.sel.id : "__none__";
      map.setFilter(`${lvl}-sel`, ["==", ["to-string", ["get", "id"]], id]);
    }
  }

  // ------------------------------------------------------------ map
  async function baseStyle() {
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch("https://tiles.openfreemap.org/styles/dark", { signal: ctl.signal });
      clearTimeout(to);
      if (!r.ok) throw new Error("style");
      const s = await r.json();
      s.layers = s.layers.filter((l) => l.id !== "place_state");
      for (const l of s.layers) {
        if (l.id.startsWith("place_country")) l.filter = ["all", l.filter || true, ["!=", ["get", "iso_a2"], "DE"]];
        if (l.type === "symbol" && l.id.startsWith("place_")) {
          l.paint = Object.assign({}, l.paint, { "text-color": "#f4f2ee", "text-halo-color": "rgba(15,17,21,0.9)", "text-halo-width": 1.4 });
        }
      }
      return s;
    } catch (e) {
      return { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#0f1115" } }] };
    }
  }

  function addDataLayers() {
    const style = map.getStyle();
    // insert data above every base-map fill/line layer, below the labels that follow them
    let last = -1;
    style.layers.forEach((l, j) => { if (l.type !== "symbol") last = j; });
    const firstSymbol = (style.layers[last + 1] || {}).id;
    const empty = { type: "FeatureCollection", features: [] };
    for (const lvl of ["lan", "krs", "gem", "hex"]) {
      map.addSource(lvl, { type: "geojson", data: geo[lvl] || empty, promoteId: "id", tolerance: 0.3 });
    }
    for (const lvl of ["lan", "krs", "gem", "hex"]) {
      map.addLayer({ id: `${lvl}-fill`, type: "fill", source: lvl, paint: { "fill-color": NODATA, "fill-opacity": FILL_OPACITY } }, firstSymbol);
      map.addLayer({ id: `${lvl}-edge`, type: "line", source: lvl, paint: {
        "line-color": "#0f1115", "line-opacity": 0.7,
        "line-width": lvl === "hex" ? ["interpolate", ["linear"], ["zoom"], 5, 0.4, 9, 1.6] : ["interpolate", ["linear"], ["zoom"], 6, 0.2, 10, 1] } }, firstSymbol);
    }
    map.addLayer({ id: "krs-border", type: "line", source: "krs", paint: { "line-color": "#ece9e4", "line-opacity": 0.28, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.4, 10, 1.1] } }, firstSymbol);
    map.addLayer({ id: "lan-border", type: "line", source: "lan", paint: { "line-color": "#ece9e4", "line-opacity": 0.6, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 10, 1.6], "line-dasharray": [3, 1.5] } }, firstSymbol);
    for (const lvl of ["lan", "krs", "gem", "hex"]) {
      map.addLayer({ id: `${lvl}-hover`, type: "line", source: lvl, filter: ["==", ["to-string", ["get", "id"]], "__none__"],
        paint: { "line-color": "#ffffff", "line-width": 1.4, "line-opacity": 0.85 } });
      map.addLayer({ id: `${lvl}-sel`, type: "line", source: lvl, filter: ["==", ["to-string", ["get", "id"]], "__none__"],
        paint: { "line-color": "#f2a93b", "line-width": 3 } });
    }
  }

  function featureAt(point) {
    const layers = LEVELS.map((l) => `${l}-fill`).filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
    const fs = map.queryRenderedFeatures(point, { layers });
    if (!fs.length) return null;
    const f = fs[0];
    return { lvl: f.layer.id.split("-")[0], id: String(f.properties.id) };
  }

  let hovered = null;
  function setHover(h) {
    if (hovered && (!h || h.lvl !== hovered.lvl || h.id !== hovered.id)) map.setFilter(`${hovered.lvl}-hover`, ["==", ["to-string", ["get", "id"]], "__none__"]);
    hovered = h;
    if (h) map.setFilter(`${h.lvl}-hover`, ["==", ["to-string", ["get", "id"]], h.id]);
  }

  function initMapEvents() {
    const tip = $("#tooltip");
    map.on("mousemove", (e) => {
      const h = featureAt(e.point);
      setHover(h);
      map.getCanvas().style.cursor = h ? "pointer" : "";
      if (!h) { tip.hidden = true; return; }
      const i = idx(h.lvl, h.id);
      if (i === undefined) { tip.hidden = true; return; }
      const v = val(h.lvl, i, state.lens);
      tip.innerHTML = `<b>${esc(nameOf(h.lvl, i) || "–")}</b><span>${esc(fmt(state.lens, v))}</span>`;
      tip.hidden = false;
      const x = e.originalEvent.clientX, y = e.originalEvent.clientY;
      tip.style.left = Math.min(x + 14, innerWidth - tip.offsetWidth - 8) + "px";
      tip.style.top = (y + 16) + "px";
    });
    map.on("mouseout", () => { setHover(null); tip.hidden = true; });
    map.on("click", (e) => select(featureAt(e.point), false));
    let lastVis = visibleLevel();
    map.on("zoomend", () => {
      const v = visibleLevel();
      applyLayers();
      if (v !== lastVis) { lastVis = v; renderLegend(); }
    });
    map.on("moveend", writeHash);
  }

  // ------------------------------------------------------------ selection
  function bboxOf(geom) {
    let b = [180, 90, -180, -90];
    const walk = (c) => { if (typeof c[0] === "number") { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; } else c.forEach(walk); };
    walk(geom.coordinates);
    return b;
  }
  const mapPadding = () => innerWidth > 860
    ? { left: 390, right: 410, top: 40, bottom: 40 }
    : { left: 20, right: 20, top: 60, bottom: innerHeight * 0.46 };

  async function select(sel, fly) {
    state.sel = sel && idx(sel.lvl, sel.id) !== undefined ? sel : null;
    if (state.sel && fly) {
      const lvl = state.sel.lvl;
      if (lvl === "gem" && state.level !== "auto" && state.level !== "gem") setLevel("auto");
      if ((lvl === "krs" || lvl === "lan") && state.level !== lvl) setLevel(lvl);
      if (lvl === "hex" && state.level !== "auto" && state.level !== "hex") setLevel("hex");
      const g = await loadGeo(lvl);
      const f = g.features.find((x) => String(x.properties.id) === state.sel.id);
      if (f) map.fitBounds(bboxOf(f.geometry), { padding: mapPadding(), maxZoom: lvl === "gem" ? 11 : lvl === "hex" ? 8.5 : 9, minZoom: lvl === "gem" ? AUTO_SWITCH_ZOOM + 0.2 : 0, duration: 900 });
    }
    setSelFilters();
    renderInfo();
    renderLegend();
    writeHash();
  }

  // ------------------------------------------------------------ hash
  function writeHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    p.set("lang", state.lang); p.set("lens", state.lens); p.set("lvl", state.level);
    if (state.sel) p.set("sel", `${state.sel.lvl}:${state.sel.id}`); else p.delete("sel");
    const s = "#" + p.toString().replace(/%2F/g, "/");
    if (s !== location.hash) history.replaceState(null, "", s);
  }

  // ------------------------------------------------------------ UI: header
  function renderStatic() {
    document.documentElement.lang = state.lang;
    $("#t-tagline").textContent = T().tagline;
    $("#btn-about").textContent = T().about;
    $("#search").placeholder = T().search;
    $("#lens-filter").placeholder = T().filter;
    $("#about-body").innerHTML = T().aboutHtml;
    $("#lang").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.lang === state.lang));
    $("#levels").innerHTML = ["auto", ...LEVELS].map((l) => `<button data-l="${l}" class="${state.level === l ? "on" : ""}">${esc(T()[l])}</button>`).join("");
    renderLensButton();
    renderLensList();
  }
  function renderLensButton() {
    const ind = IND_BY[state.lens];
    $("#lens-group").textContent = GROUPS.find((g) => g.id === ind.g)[state.lang];
    $("#lens-name").textContent = label(ind);
  }
  function renderLensList() {
    const q = norm($("#lens-filter").value.trim());
    $("#lens-list").innerHTML = GROUPS.map((g) => {
      const items = IND.filter((d) => d.g === g.id && (!q || norm(label(d)).includes(q) || norm(g[state.lang]).includes(q)));
      if (!items.length) return "";
      return `<div class="lg"><h4>${esc(g[state.lang])}</h4>${items.map((d) =>
        `<button data-k="${d.k}" class="${d.k === state.lens ? "on" : ""}">${esc(label(d))}</button>`).join("")}</div>`;
    }).join("");
  }
  function openLensMenu(open) {
    const m = $("#lens-menu");
    m.hidden = !open;
    $("#lens-btn").setAttribute("aria-expanded", String(open));
    if (open) { $("#lens-filter").value = ""; renderLensList(); $("#lens-filter").focus(); }
  }

  function setLevel(l) {
    state.level = l;
    $("#levels").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.l === l));
    applyLayers();
    renderLegend();
    renderInfo();
    writeHash();
  }
  function setLens(k) {
    state.lens = k;
    state.hoverBin = null;
    renderLensButton();
    applyLayers();
    renderLegend();
    renderInfo();
    writeHash();
  }

  // ------------------------------------------------------------ UI: info panel
  const sortedCache = new Map();
  function percentile(lvl, k, v) {
    const key = lvl + "|" + k;
    if (!sortedCache.has(key)) sortedCache.set(key, values(lvl, k).sort((a, b) => a - b));
    const s = sortedCache.get(key);
    let lo = 0, hi = s.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < v) lo = m + 1; else hi = m; }
    let up = lo;
    while (up < s.length && s[up] === v) up++;
    return s.length ? (100 * (lo + up) / 2) / s.length : 0;
  }

  function hero(lvl, i) {
    const k = state.lens, v = i === null ? deVal(k) : val(lvl, i, k), dv = deVal(k);
    const color = i === null ? colorFor(visibleLevel(), k, v) : colorFor(lvl, k, v);
    let cmp = "";
    if (i !== null && v !== null && dv !== null) {
      const p = percentile(lvl, k, v);
      cmp = `<div class="hd">${esc(T().germany)} <em>${esc(fmt(k, dv))}</em> · ${esc(T().pctOf(Math.round(p), T().units[lvl]))}</div>`;
    }
    return `<div class="hero" style="border-left-color:${color}">
      <div class="hv">${esc(v === null ? "–" : fmt(k, v))}</div><div class="hl">${esc(label(IND_BY[k]))}</div>${cmp}</div>
      ${v === null ? `<div class="note">${esc(T().noData)}</div>` : ""}`;
  }

  function linkTo(lvl, id, text) { return `<a data-sel="${lvl}:${esc(id)}">${esc(text)}</a>`; }

  function stats(lvl, i) {
    const pop = i === null ? deVal("pop") : val(lvl, i, "pop");
    const area = i === null ? de.area[0] : D[lvl].area[i];
    const dens = i === null ? deVal("density") : val(lvl, i, "density");
    return `<div class="stats"><div><b>${fmtInt(pop)}</b><span>${esc(T().popShort)}</span></div>
      <div><b>${nf(0).format(area)}</b><span>km² ${esc(T().land)}</span></div>
      <div><b>${dens === null ? "–" : fmtInt(dens)}</b><span>${esc(T().perKm2)}</span></div></div>`;
  }

  function ageCols(lvl, i) {
    const a = i === null ? de.age[0] : D[lvl].age[i], ref = de.age[0];
    if (!a || a.every((x) => x === null)) return "";
    const W = 340, H = 110, top = 14, bot = 18, n = 9, gap = 6, cw = (W - gap * (n - 1)) / n;
    const max = Math.max(...a.map((x) => x || 0), ...ref, 1);
    const y = (v) => top + (H - top - bot) * (1 - v / max);
    const color = colorAt(SEQ, 0.75);
    let s = `<svg class="agecols" viewBox="0 0 ${W} ${H}" role="img">`;
    for (let r = 0; r < n; r++) {
      const x = r * (cw + gap), v = a[r] || 0;
      s += `<rect x="${x}" y="${y(v)}" width="${cw}" height="${H - bot - y(v)}" rx="2" fill="${color}" opacity="${i === null ? 0.85 : 1}"></rect>`;
      if (i !== null) s += `<line x1="${x - 1}" x2="${x + cw + 1}" y1="${y(ref[r])}" y2="${y(ref[r])}" stroke="#ece9e4" stroke-width="2"></line>`;
      s += `<text x="${x + cw / 2}" y="${y(Math.max(v, i !== null ? ref[r] : 0)) - 4}" text-anchor="middle">${nf(0).format(v)}</text>`;
      s += `<text x="${x + cw / 2}" y="${H - 4}" text-anchor="middle">${window.AGE_GROUPS[r]}</text>`;
    }
    return s + "</svg>";
  }

  function profile(lvl, i) {
    let h = `<div class="block"><h3>${esc(T().profile)}<small>${esc(T().pctKey(T().units[lvl]))}</small></h3>`;
    for (const g of GROUPS) {
      h += `<div class="pgroup">${esc(g[state.lang])}</div>`;
      for (const ind of IND.filter((d) => d.g === g.id)) {
        const v = val(lvl, i, ind.k), dv = deVal(ind.k);
        const p = v === null ? null : percentile(lvl, ind.k, v);
        const pd = dv === null ? null : percentile(lvl, ind.k, dv);
        h += `<div class="prow ${ind.k === state.lens ? "on" : ""}" data-k="${ind.k}" title="${esc(T().germany)}: ${esc(fmt(ind.k, dv))}">
          <span>${esc(label(ind))}</span><span class="pv">${esc(fmt(ind.k, v))}</span>
          <span class="pbar">${p !== null ? `<i style="width:${p.toFixed(1)}%"></i>` : ""}
          ${pd !== null ? `<b style="left:calc(${pd.toFixed(1)}% - 1px)"></b>` : ""}</span></div>`;
      }
    }
    return h + "</div>";
  }

  function ranking() {
    const L = D.gem; if (!L) return "";
    const k = state.lens, ci = L.ci[k], pi = L.ci.pop, rows = [];
    L.rows.forEach((r, i) => { if (r[pi] >= 10000 && r[ci] !== null) rows.push([r[ci], i]); });
    rows.sort((a, b) => b[0] - a[0]);
    const li = (arr) => arr.map(([v, i]) => `<li>${linkTo("gem", L.ids[i], L.names[i])}<span>${esc(fmt(k, v))}</span></li>`).join("");
    return `<div class="block"><h3>${esc(T().extremes)}<small>${esc(T().extremesSub)}</small></h3>
      <div class="rank"><div><h4>↑ ${esc(T().highest)}</h4><ol>${li(rows.slice(0, 5))}</ol></div>
      <div><h4>↓ ${esc(T().lowest)}</h4><ol>${li(rows.slice(-5).reverse())}</ol></div></div></div>`;
  }

  function renderInfo() {
    const t = T();
    let h = "";
    if (!state.sel) {
      h += `<div class="kicker"><span>${esc(t.whole)}</span></div><div class="place-name">${esc(t.germany)}</div>`;
      h += stats(null, null) + hero(null, null);
      h += `<div class="note">${esc(t.tap)}</div>`;
      h += ranking();
      h += `<div class="block"><h3>${esc(t.ageStructure)}<small>%</small></h3>${ageCols(null, null)}</div>`;
    } else {
      const { lvl, id } = state.sel, i = idx(lvl, id), L = D[lvl];
      let kick = "", sub = "";
      if (lvl === "hex") kick = t.hexOf(nf(1).format(L.area[i]));
      if (lvl === "gem") {
        kick = `${t.gemL}${L.bez[i] && L.bez[i] !== "Gemeinde" ? " · " + L.bez[i] : ""}`;
        const ki = idx("krs", id.slice(0, 5)), la = idx("lan", id.slice(0, 2));
        sub = [ki !== undefined ? linkTo("krs", id.slice(0, 5), nameOf("krs", ki)) : "", la !== undefined ? linkTo("lan", id.slice(0, 2), nameOf("lan", la)) : ""].filter(Boolean).join(" · ");
      }
      if (lvl === "krs") {
        kick = `${t.krsL} · ${L.bez[i]}`;
        const la = idx("lan", id.slice(0, 2));
        sub = la !== undefined ? linkTo("lan", id.slice(0, 2), nameOf("lan", la)) : "";
      }
      if (lvl === "lan") kick = t.lanL;
      h += `<div class="kicker"><span>${esc(kick)}</span><button class="x" id="sel-close" aria-label="${esc(t.close)}">×</button></div>
        <div class="place-name">${esc(nameOf(lvl, i) || "–")}</div>${sub ? `<div class="place-sub">${sub}</div>` : ""}`;
      h += stats(lvl, i) + hero(lvl, i);
      if (lvl === "hex" && L.comp[i] && L.comp[i].length) {
        h += `<div class="lives">${esc(t.livesIn)} ${L.comp[i].filter(([, p]) => p > 0).map(([ags, p]) => {
          const gi = idx("gem", ags);
          return `${gi !== undefined ? linkTo("gem", ags, nameOf("gem", gi)) : esc(ags)} ${p}%`;
        }).join(", ")}</div>`;
      }
      h += profile(lvl, i);
      h += `<div class="block"><h3>${esc(t.ageStructure)}<small>${esc(t.ageNote)}</small></h3>${ageCols(lvl, i)}</div>`;
    }
    $("#info").innerHTML = h;
    const c = $("#sel-close"); if (c) c.onclick = () => select(null);
  }

  // ------------------------------------------------------------ legend: histogram + colour bar
  function renderLegend() {
    const lvl = visibleLevel(), k = state.lens, ind = IND_BY[k], L = D[lvl], el = $("#legend");
    if (!L) { el.innerHTML = ""; return; }
    const s = scale(lvl, k), vs = values(lvl, k);
    const NB = 40, counts = new Array(NB).fill(0);
    vs.forEach((v) => counts[Math.min(NB - 1, Math.max(0, Math.floor(s.t(v) * NB)))]++);
    const maxC = Math.max(...counts, 1), W = 332, H = 46, bw = W / NB, barY = H + 4;
    const edges = (b) => [b === 0 ? -Infinity : s.inv(b / NB), b === NB - 1 ? Infinity : s.inv((b + 1) / NB)];
    const grad = s.ramp.map((c, j) => `<stop offset="${(100 * j) / (s.ramp.length - 1)}%" stop-color="${c}"/>`).join("");
    let svg = `<svg viewBox="0 0 ${W} ${H + 44}"><defs><linearGradient id="lg">${grad}</linearGradient></defs>`;
    counts.forEach((c, b) => {
      const h = c ? Math.max(1.5, (H - 2) * Math.sqrt(c / maxC)) : 0;
      svg += `<rect x="${b * bw + 0.5}" y="${H - h}" width="${bw - 1}" height="${h}" fill="#4a505d"></rect>`;
      svg += `<rect class="hit" data-b="${b}" x="${b * bw}" y="0" width="${bw}" height="${H + 14}" fill="transparent"></rect>`;
    });
    svg += `<rect x="0" y="${barY}" width="${W}" height="10" rx="2" fill="url(#lg)"></rect>`;
    const mark = (v, txt, strong) => {
      if (v === null || v === undefined) return "";
      const x = Math.min(1, Math.max(0, s.t(v))) * W;
      const anchor = x < 70 ? "start" : x > W - 70 ? "end" : "middle";
      const yT = strong ? barY + 38 : barY + 25;
      return `<path d="M${x} ${barY + 11} l-4 6 h8 z" fill="${strong ? "#f2a93b" : "#ece9e4"}"></path>
        <text x="${x}" y="${yT}" text-anchor="${anchor}" style="fill:${strong ? "#f2a93b" : "#ece9e4"}">${esc(txt)}</text>`;
    };
    svg += mark(deVal(k), `${T().germany} ${fmt(k, deVal(k), true)}`, false);
    if (state.sel) {
      const i = idx(state.sel.lvl, state.sel.id);
      if (i !== undefined) svg += mark(val(state.sel.lvl, i, k), `${nameOf(state.sel.lvl, i)} ${fmt(k, val(state.sel.lvl, i, k), true)}`, true);
    }
    svg += `<text x="0" y="${barY - 3 - H + 8}" style="fill:#807c77">${esc(fmt(k, s.lo, true))}</text>
      <text x="${W}" y="${barY - 3 - H + 8}" text-anchor="end" style="fill:#807c77">${esc(fmt(k, s.hi, true))}</text></svg>`;
    el.innerHTML = `<div class="ls">${esc(T().legendSrc(k === "chg"))} · ${esc(T().units[lvl])}</div>
      <div class="lt">${esc(label(ind))}</div><p>${esc(desc(ind))}</p>${svg}
      <div class="hint">${esc(T().legendHint(vs.length, T().units[lvl]))}</div>`;
    el.querySelectorAll("rect.hit").forEach((r) => {
      r.addEventListener("mouseenter", () => { state.hoverBin = { lvl, range: edges(+r.dataset.b) }; map.setPaintProperty(`${lvl}-fill`, "fill-opacity", opacityExpr(lvl)); });
    });
    el.querySelector("svg").addEventListener("mouseleave", () => { state.hoverBin = null; map.setPaintProperty(`${lvl}-fill`, "fill-opacity", opacityExpr(lvl)); });
  }

  // ------------------------------------------------------------ search
  let searchIndex = [];
  function buildSearch() {
    searchIndex = [];
    const add = (lvl, i, sub) => searchIndex.push({ lvl, id: D[lvl].ids[i], name: D[lvl].names[i], n: norm(D[lvl].names[i]), sub });
    D.lan.ids.forEach((_, i) => add("lan", i, T().lanL));
    D.krs.ids.forEach((id, i) => add("krs", i, `${D.krs.bez[i]}`));
    D.gem.ids.forEach((id, i) => {
      const ki = idx("krs", id.slice(0, 5));
      add("gem", i, ki !== undefined ? nameOf("krs", ki) : T().gemL);
    });
  }
  function initSearch() {
    const inp = $("#search"), ul = $("#search-results");
    let items = [], on = 0;
    const draw = () => {
      ul.innerHTML = items.map((it, j) => `<li class="${j === on ? "on" : ""}" data-j="${j}"><span>${esc(it.name)}</span><small>${esc(it.sub)}</small></li>`).join("");
      ul.hidden = !items.length;
    };
    inp.addEventListener("input", () => {
      const q = norm(inp.value.trim());
      if (q.length < 2) { items = []; draw(); return; }
      const starts = [], inc = [];
      for (const it of searchIndex) {
        if (it.n.startsWith(q)) starts.push(it); else if (it.n.includes(q)) inc.push(it);
      }
      const rank = { gem: 0, krs: 1, lan: 2 };
      const pop = (it) => val(it.lvl, idx(it.lvl, it.id), "pop") || 0;
      starts.sort((a, b) => (a.n === q ? -1 : 0) - (b.n === q ? -1 : 0) || pop(b) - pop(a) || rank[a.lvl] - rank[b.lvl]);
      inc.sort((a, b) => pop(b) - pop(a));
      items = starts.concat(inc).slice(0, 12); on = 0; draw();
    });
    const pick = (it) => { if (!it) return; inp.value = it.name; items = []; draw(); inp.blur(); select({ lvl: it.lvl, id: it.id }, true); };
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { on = Math.min(items.length - 1, on + 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { on = Math.max(0, on - 1); draw(); e.preventDefault(); }
      else if (e.key === "Enter") pick(items[on]);
      else if (e.key === "Escape") { items = []; draw(); }
    });
    ul.addEventListener("mousedown", (e) => { const li = e.target.closest("li"); if (li) pick(items[+li.dataset.j]); });
    inp.addEventListener("blur", () => setTimeout(() => { items = []; draw(); }, 150));
  }


  // ------------------------------------------------------------ boot
  async function main() {
    const [st, dE, lan, krs, hex, gem] = await Promise.all([baseStyle(), loadValues("de"), loadValues("lan"), loadValues("krs"), loadValues("hex"), loadValues("gem")]);
    de = dE; D.lan = lan; D.krs = krs; D.hex = hex; D.gem = gem;
    renderStatic();
    map = new maplibregl.Map({
      container: "map", style: st, hash: "map", center: [10.4, 51.15], zoom: 5.6, minZoom: 4, maxZoom: 13,
      attributionControl: { compact: true, customAttribution: "Daten: Zensus 2022 © Statistische Ämter des Bundes und der Länder, dl-de/by-2-0 · Grenzen © GeoBasis-DE / BKG (2025)" },
    });
    if (!location.hash.includes("map=")) map.fitBounds([[5.87, 47.27], [15.04, 55.06]], { padding: mapPadding(), duration: 0 });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    map.on("load", async () => {
      addDataLayers();
      await Promise.all([loadGeo("hex"), loadGeo("lan"), loadGeo("krs")]);
      if (state.sel && state.sel.lvl === "gem") await loadGeo("gem");
      applyLayers();
      setSelFilters();
      renderLegend();
      initMapEvents();
      $("#loading").remove();
    });
    renderInfo();
    buildSearch();
    initSearch();

    $("#lens-btn").addEventListener("click", (e) => { e.stopPropagation(); openLensMenu($("#lens-menu").hidden); });
    $("#lens-filter").addEventListener("input", renderLensList);
    $("#lens-filter").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { const b = $("#lens-list button"); if (b) { setLens(b.dataset.k); openLensMenu(false); } }
    });
    $("#lens-list").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { setLens(b.dataset.k); openLensMenu(false); } });
    document.addEventListener("click", (e) => { if (!e.target.closest(".picker")) openLensMenu(false); });
    $("#levels").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setLevel(b.dataset.l); });
    $("#lang").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.dataset.lang === state.lang) return;
      state.lang = b.dataset.lang;
      renderStatic(); buildSearch(); renderInfo(); renderLegend(); writeHash();
    });
    $("#btn-about").addEventListener("click", () => { $("#about").hidden = false; });
    $("#about-close").addEventListener("click", () => { $("#about").hidden = true; });
    $("#about").addEventListener("click", (e) => { if (e.target.id === "about") $("#about").hidden = true; });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { $("#about").hidden = true; openLensMenu(false); }
      if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $("#search").focus(); }
    });
    $("#info").addEventListener("click", (e) => {
      const a = e.target.closest("[data-sel]");
      if (a) { const [l, id] = a.dataset.sel.split(":"); select({ lvl: l, id }, true); return; }
      const r = e.target.closest(".prow");
      if (r) setLens(r.dataset.k);
    });
    writeHash();
  }
  main().catch((e) => { console.error(e); $("#loading").textContent = "Error: " + e.message; });
})();
