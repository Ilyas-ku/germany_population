/* Wabenatlas – Zensus 2022 hexagon map */
(() => {
  "use strict";
  const IND = window.INDICATORS, GROUPS = window.GROUPS, STR = window.STR;
  const IND_BY = Object.fromEntries(IND.map((d) => [d.k, d]));
  const LEVELS = ["hex", "gem", "krs", "lan"];
  const AUTO_SWITCH_ZOOM = 8;
  const SEQ = ["#eef3fc", "#d3e0f7", "#aec5ef", "#84a5e3", "#5c85d6", "#3d67c3", "#2b4ea6", "#1d3a84", "#132a63"];
  const DIV = ["#b5481f", "#dd7b45", "#f2b48a", "#fae3d2", "#f4f4f4", "#d7e3f6", "#9dbbeb", "#5f8ad7", "#2d58b5"];
  const NODATA = "#e6e6e9";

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
    const base = 0.86;
    if (!state.hoverBin || state.hoverBin.lvl !== lvl) return base;
    const k = state.lens, [a, b] = state.hoverBin.range;
    return ["case", ["all", ["==", ["typeof", ["get", k]], "number"], [">=", ["get", k], a], ["<", ["get", k], b]], 0.97, 0.12];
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
      const r = await fetch("https://tiles.openfreemap.org/styles/positron", { signal: ctl.signal });
      clearTimeout(to);
      if (!r.ok) throw new Error("style");
      const s = await r.json();
      s.layers = s.layers.filter((l) => l.id !== "label_state");
      for (const l of s.layers) {
        if (l.id.startsWith("label_country")) l.filter = ["all", l.filter || true, ["!=", ["get", "iso_a2"], "DE"]];
      }
      return s;
    } catch (e) {
      return { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#f2f2ef" } }] };
    }
  }

  function addDataLayers() {
    const style = map.getStyle();
    const firstSymbol = (style.layers.find((l) => l.type === "symbol") || {}).id;
    const empty = { type: "FeatureCollection", features: [] };
    for (const lvl of ["lan", "krs", "gem", "hex"]) {
      map.addSource(lvl, { type: "geojson", data: geo[lvl] || empty, promoteId: "id", tolerance: 0.3 });
    }
    for (const lvl of ["lan", "krs", "gem", "hex"]) {
      map.addLayer({ id: `${lvl}-fill`, type: "fill", source: lvl, paint: { "fill-color": NODATA, "fill-opacity": 0.86 } }, firstSymbol);
      map.addLayer({ id: `${lvl}-edge`, type: "line", source: lvl, paint: {
        "line-color": "#ffffff", "line-opacity": lvl === "hex" ? 0.55 : 0.6,
        "line-width": lvl === "hex" ? ["interpolate", ["linear"], ["zoom"], 5, 0.3, 9, 1.2] : ["interpolate", ["linear"], ["zoom"], 6, 0.2, 10, 0.9] } }, firstSymbol);
    }
    map.addLayer({ id: "krs-border", type: "line", source: "krs", paint: { "line-color": "#3b3f48", "line-opacity": 0.45, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.4, 10, 1.1] } }, firstSymbol);
    map.addLayer({ id: "lan-border", type: "line", source: "lan", paint: { "line-color": "#2b2f38", "line-opacity": 0.7, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 10, 1.8] } }, firstSymbol);
    for (const lvl of ["lan", "krs", "gem", "hex"]) {
      map.addLayer({ id: `${lvl}-hover`, type: "line", source: lvl, filter: ["==", ["to-string", ["get", "id"]], "__none__"],
        paint: { "line-color": "#111", "line-width": 1.4, "line-opacity": 0.8 } });
      map.addLayer({ id: `${lvl}-sel`, type: "line", source: lvl, filter: ["==", ["to-string", ["get", "id"]], "__none__"],
        paint: { "line-color": "#0b0d12", "line-width": 3 } });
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
      tip.innerHTML = `<b>${esc(nameOf(h.lvl, i) || "–")}</b>${esc(label(IND_BY[state.lens]))}: ${esc(fmt(state.lens, v))}`;
      tip.hidden = false;
      const x = e.originalEvent.clientX, y = e.originalEvent.clientY;
      tip.style.left = Math.min(x + 14, innerWidth - tip.offsetWidth - 8) + "px";
      tip.style.top = (y + 16) + "px";
    });
    map.on("mouseout", () => { setHover(null); tip.hidden = true; });
    map.on("click", (e) => {
      const h = featureAt(e.point);
      select(h, false);
    });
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
  async function select(sel, fly) {
    state.sel = sel && idx(sel.lvl, sel.id) !== undefined ? sel : null;
    if (state.sel && fly) {
      const lvl = state.sel.lvl;
      if (lvl === "gem" && state.level !== "auto" && state.level !== "gem") setLevel("auto");
      if ((lvl === "krs" || lvl === "lan") && state.level !== lvl) setLevel(lvl);
      if (lvl === "hex" && state.level !== "auto" && state.level !== "hex") setLevel("hex");
      const g = await loadGeo(lvl);
      const f = g.features.find((x) => String(x.properties.id) === state.sel.id);
      if (f) {
        const pad = innerWidth > 860 ? { left: 420, right: 60, top: 80, bottom: 60 } : { left: 30, right: 30, top: 120, bottom: innerHeight * 0.48 };
        map.fitBounds(bboxOf(f.geometry), { padding: pad, maxZoom: lvl === "gem" ? 11 : lvl === "hex" ? 8.5 : 9, minZoom: lvl === "gem" ? AUTO_SWITCH_ZOOM + 0.2 : 0, duration: 900 });
      }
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

  // ------------------------------------------------------------ UI: static
  function renderStatic() {
    document.documentElement.lang = state.lang;
    $("#t-tagline").textContent = T().tagline;
    $("#btn-about").textContent = T().about;
    $("#btn-lang").textContent = T().other;
    $("#search").placeholder = T().search;
    $("#about-body").innerHTML = T().aboutHtml;
    const sel = $("#lens");
    sel.innerHTML = GROUPS.map((g) => `<optgroup label="${esc(g[state.lang])}">${IND.filter((d) => d.g === g.id)
      .map((d) => `<option value="${d.k}">${esc(label(d))}</option>`).join("")}</optgroup>`).join("");
    sel.value = state.lens;
    const lv = $("#levels");
    lv.innerHTML = ["auto", ...LEVELS].map((l) => `<button data-l="${l}" class="${state.level === l ? "on" : ""}">${esc(T()[l])}</button>`).join("");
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
    $("#lens").value = k;
    applyLayers();
    renderLegend();
    renderInfo();
    writeHash();
  }

  // ------------------------------------------------------------ UI: info panel
  function bigValue(lvl, i) {
    const k = state.lens, v = i === null ? deVal(k) : val(lvl, i, k);
    const color = i === null ? colorFor(visibleLevel(), k, v) : colorFor(lvl, k, v);
    return `<div class="big"><div class="swatch" style="background:${color}"></div><div>
      <div class="big-val">${esc(v === null ? "–" : fmt(k, v))}</div><div class="big-lab">${esc(label(IND_BY[k]))}</div></div></div>
      ${v === null ? `<div class="muted">${esc(T().noData)}</div>` : ""}`;
  }

  function linkTo(lvl, id, text) {
    return `<a data-sel="${lvl}:${esc(id)}">${esc(text)}</a>`;
  }

  function ageChart(lvl, i) {
    const a = i === null ? de.age[0] : D[lvl].age[i];
    const ref = de.age[0];
    if (!a || a.every((x) => x === null)) return "";
    const W = 330, rowH = 17, labW = 44, max = Math.max(...a.map((x) => x || 0), ...ref, 1);
    const sx = (v) => ((W - labW - 44) * v) / max;
    let s = `<svg class="agechart" viewBox="0 0 ${W} ${rowH * 9 + 4}" role="img">`;
    for (let r = 8; r >= 0; r--) {
      const y = (8 - r) * rowH + 2, v = a[r] || 0;
      s += `<text x="${labW - 6}" y="${y + 12}" text-anchor="end">${window.AGE_GROUPS[r]}</text>`;
      s += `<rect x="${labW}" y="${y + 2}" width="${sx(v)}" height="${rowH - 5}" rx="2" fill="#5c85d6"></rect>`;
      if (i !== null) s += `<rect x="${labW}" y="${y + 1}" width="${sx(ref[r])}" height="${rowH - 3}" fill="none" stroke="#16181d" stroke-width="1" stroke-dasharray="2 2"></rect>`;
      s += `<text x="${labW + Math.max(sx(v), i !== null ? sx(ref[r]) : 0) + 5}" y="${y + 12}">${esc(fmt("u18", v))}</text>`;
    }
    return s + "</svg>";
  }

  function profile(lvl, i) {
    let h = `<div class="sec"><h3>${esc(T().profile)}</h3>
      <div class="plegend"><span><i class="pdot-l" style="width:9px;height:9px;border-radius:50%;background:#5c85d6;border:1.5px solid #1b2a52"></i>${esc(nameOf(lvl, i) || "")}</span>
      <span><i style="width:1.5px;height:11px;background:#555b66"></i>${esc(T().vsDE)}</span></div>`;
    for (const g of GROUPS) {
      h += `<div class="pgroup">${esc(g[state.lang])}</div>`;
      for (const ind of IND.filter((d) => d.g === g.id)) {
        const v = val(lvl, i, ind.k), s = scale(lvl, ind.k), dv = deVal(ind.k);
        const pos = (x) => `calc(6px + ${(Math.min(1, Math.max(0, s.t(x))) * 100).toFixed(1)}% - ${(Math.min(1, Math.max(0, s.t(x))) * 12).toFixed(1)}px)`;
        h += `<div class="prow ${ind.k === state.lens ? "on" : ""}" data-k="${ind.k}"><span>${esc(label(ind))}</span>
          <span class="pv">${esc(fmt(ind.k, v))}</span><span class="ptrack">
          ${dv !== null ? `<span class="ptick" style="left:${pos(dv)}"></span>` : ""}
          ${v !== null ? `<span class="pdot" style="left:${pos(v)};background:${colorFor(lvl, ind.k, v)}"></span>` : ""}</span></div>`;
      }
    }
    return h + "</div>";
  }

  function extremes() {
    const L = D.gem; if (!L) return "";
    const k = state.lens, ci = L.ci[k], pi = L.ci.pop;
    const rows = [];
    L.rows.forEach((r, i) => { if (r[pi] >= 10000 && r[ci] !== null) rows.push([r[ci], i]); });
    rows.sort((a, b) => b[0] - a[0]);
    const li = (arr) => arr.map(([v, i]) => `<li>${linkTo("gem", L.ids[i], L.names[i])}<span>${esc(fmt(k, v))}</span></li>`).join("");
    return `<div class="sec"><h3>${esc(T().extremes)}</h3><div class="muted">${esc(T().extremesSub)}</div>
      <div class="ext"><div><h4>${esc(T().highest)}</h4><ol>${li(rows.slice(0, 5))}</ol></div>
      <div><h4>${esc(T().lowest)}</h4><ol>${li(rows.slice(-5).reverse())}</ol></div></div></div>`;
  }

  function renderInfo() {
    const el = $("#info");
    const t = T();
    let h = "";
    if (!state.sel) {
      h += `<div class="kicker">${esc(t.whole)}</div><div class="place-name">${esc(t.germany)}</div>
        <div class="place-sub">${esc(t.population)}: <b>${fmtInt(deVal("pop"))}</b></div>`;
      h += bigValue(null, null);
      h += `<div class="muted">${esc(t.tap)}</div>`;
      h += extremes();
      h += `<div class="sec"><h3>${esc(t.ageStructure)}</h3>${ageChart(null, null)}</div>`;
    } else {
      const { lvl, id } = state.sel, i = idx(lvl, id), L = D[lvl];
      let kick = "", sub = "";
      if (lvl === "hex") kick = t.hexOf(nf(1).format(L.area[i]));
      if (lvl === "gem") {
        kick = `${t.gemL}${L.bez[i] && !/^Gemeinde$/.test(L.bez[i]) ? " · " + L.bez[i] : ""}`;
        const ki = idx("krs", id.slice(0, 5)), la = idx("lan", id.slice(0, 2));
        sub = [ki !== undefined ? linkTo("krs", id.slice(0, 5), nameOf("krs", ki)) : "", la !== undefined ? linkTo("lan", id.slice(0, 2), nameOf("lan", la)) : ""].filter(Boolean).join(", ");
      }
      if (lvl === "krs") {
        kick = `${t.krsL} · ${L.bez[i]}`;
        const la = idx("lan", id.slice(0, 2));
        sub = la !== undefined ? linkTo("lan", id.slice(0, 2), nameOf("lan", la)) : "";
      }
      if (lvl === "lan") kick = t.lanL;
      h += `<div class="kicker"><span>${esc(kick)}</span><button class="x" id="sel-close" aria-label="${esc(t.close)}">×</button></div>
        <div class="place-name">${esc(nameOf(lvl, i) || "–")}</div>
        ${sub ? `<div class="place-sub">${sub}</div>` : ""}
        <div class="place-sub">${esc(t.population)}: <b>${fmtInt(val(lvl, i, "pop"))}</b></div>`;
      h += bigValue(lvl, i);
      h += `<div class="meta-line">${esc(t.germany)}: ${esc(fmt(state.lens, deVal(state.lens)))}</div>`;
      if (lvl !== "hex") h += `<div class="meta-line">${esc(t.landArea)}: ${nf(1).format(L.area[i])} km²</div>`;
      if (lvl === "hex" && L.comp[i] && L.comp[i].length) {
        h += `<div class="meta-line" style="margin-top:6px">${esc(t.livesIn)} ${L.comp[i].filter(([, p]) => p > 0).map(([ags, p]) => {
          const gi = idx("gem", ags);
          return `${gi !== undefined ? linkTo("gem", ags, nameOf("gem", gi)) : esc(ags)} ${p}%`;
        }).join(", ")}</div>`;
      }
      h += profile(lvl, i);
      h += `<div class="sec"><h3>${esc(t.ageStructure)}</h3><div class="muted">${esc(t.ageNote)}</div>${ageChart(lvl, i)}</div>`;
    }
    el.innerHTML = h;
    const c = $("#sel-close"); if (c) c.onclick = () => select(null);
  }

  // ------------------------------------------------------------ legend / histogram
  function renderLegend() {
    const lvl = visibleLevel(), k = state.lens, ind = IND_BY[k], L = D[lvl], el = $("#legend");
    if (!L) { el.innerHTML = ""; return; }
    const s = scale(lvl, k), vs = values(lvl, k);
    const NB = 30, counts = new Array(NB).fill(0);
    const binOf = (v) => Math.min(NB - 1, Math.max(0, Math.floor(s.t(v) * NB)));
    vs.forEach((v) => counts[binOf(v)]++);
    const maxC = Math.max(...counts, 1), W = 308, H = 64, bw = W / NB;
    const edges = (b) => [b === 0 ? -Infinity : s.inv(b / NB), b === NB - 1 ? Infinity : s.inv((b + 1) / NB)];
    let svg = `<svg viewBox="0 0 ${W} ${H + 30}">`;
    counts.forEach((c, b) => {
      const h = c ? Math.max(2, (H - 4) * Math.sqrt(c / maxC)) : 0;
      svg += `<rect class="bar" data-b="${b}" x="${b * bw + 0.5}" y="${H - h}" width="${bw - 1}" height="${h}" fill="${colorAt(s.ramp, (b + 0.5) / NB)}"></rect>`;
      svg += `<rect class="bar" data-b="${b}" x="${b * bw}" y="0" width="${bw}" height="${H}" fill="transparent"></rect>`;
    });
    const mark = (v, txt, y, strong) => {
      if (v === null || v === undefined) return "";
      const x = Math.min(1, Math.max(0, s.t(v))) * W;
      const anchor = x < 60 ? "start" : x > W - 60 ? "end" : "middle";
      return `<line x1="${x}" x2="${x}" y1="${strong ? 0 : 6}" y2="${H + 2}" stroke="#16181d" stroke-width="${strong ? 1.6 : 1}" ${strong ? "" : 'stroke-dasharray="3 2"'}></line>
        <text x="${x}" y="${y}" text-anchor="${anchor}" style="font-weight:${strong ? 600 : 400}">${esc(txt)}</text>`;
    };
    svg += mark(deVal(k), `${T().germany} ${fmt(k, deVal(k), true)}`, H + 14, false);
    if (state.sel) {
      const i = idx(state.sel.lvl, state.sel.id), v = i !== undefined ? val(state.sel.lvl, i, k) : null;
      if (i !== undefined) svg += mark(v, `${nameOf(state.sel.lvl, i)} ${fmt(k, v, true)}`, H + 27, true);
    }
    svg += "</svg>";
    el.innerHTML = `<div class="lt"><b>${esc(label(ind))}</b><small>Zensus 2022${k === "chg" ? " · 2011" : ""}</small></div>
      <p>${esc(desc(ind))}</p>${svg}
      <div class="lfoot"><span>≤ ${esc(fmt(k, s.lo))}</span><span>≥ ${esc(fmt(k, s.hi))}</span></div>
      <div class="hint">${esc(T().legendHint(vs.length, T().units[lvl]))}</div>`;
    el.querySelectorAll("rect.bar").forEach((r) => {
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
      attributionControl: { compact: innerWidth < 860, customAttribution: "Daten: Zensus 2022 © Statistische Ämter des Bundes und der Länder, dl-de/by-2-0 · Grenzen © GeoBasis-DE / BKG (2025)" },
    });
    if (!location.hash.includes("map=")) map.fitBounds([[5.87, 47.27], [15.04, 55.06]], { padding: innerWidth > 860 ? { left: 410, right: 40, top: 70, bottom: 20 } : 20, duration: 0 });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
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

    $("#lens").addEventListener("change", (e) => setLens(e.target.value));
    $("#levels").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setLevel(b.dataset.l); });
    $("#btn-lang").addEventListener("click", () => {
      state.lang = state.lang === "en" ? "de" : "en";
      renderStatic(); buildSearch(); renderInfo(); renderLegend(); writeHash();
    });
    $("#btn-about").addEventListener("click", () => { $("#about").hidden = false; });
    $("#about-close").addEventListener("click", () => { $("#about").hidden = true; });
    $("#about").addEventListener("click", (e) => { if (e.target.id === "about") $("#about").hidden = true; });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#about").hidden = true; });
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
