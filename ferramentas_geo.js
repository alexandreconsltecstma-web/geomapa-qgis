/* GeoMapa – ferramentas de geoprocessamento para o consultor ambiental (arquivo 12_ferramentas.js)
   ───────────────────────────────────────────────────────────────────────────────────────────────
   COMO SE REGISTRA
   Roda DEPOIS de ferramentas.js (<script src="ferramentas_geo.js"></script> logo após ele). Como ABAS fica dentro da
   função anônima de ferramentas.js (não é global), este arquivo faz duas coisas:
     1) acrescenta dois grupos novos ("Geoprocessamento" e "Dados") no painel da aba "Ferramentas" (data-painel="ferr"),
        com botões .fbtn iguais aos de lá (o clique é tratado aqui; stopPropagation evita o ABAS.find de ferramentas.js);
     2) expõe window.GeoFerr com as funções e com GeoFerr.itens — a lista no MESMO formato de ABAS
        ([rótulo, ícone, função, tamanho, estado]) — para quem preferir copiar os itens para dentro de ABAS depois
        (então use GeoFerr.icones[nome] no lugar de I[nome] e apague a chamada registrar() no fim deste arquivo).
   Ferramentas: conversor de coordenadas, buffer, APP sobre o lote, perfil de elevação, importar pontos,
   exportar KML/GeoJSON, tabela de atributos do tema. Tudo grátis, sem chave; única rede nova: Open-Meteo (perfil).
   Globais usados: mapa, estado, definirPonto, temaEstado, ol, turf. Não altera nenhum outro arquivo. */
"use strict";
(() => {
  if (window.GeoFerr) return;
  const $ = (id) => document.getElementById(id);
  const geo = new ol.format.GeoJSON({ featureProjection: "EPSG:3857", dataProjection: "EPSG:4326" });
  const nf = (v, d = 2) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let tmAv = null;
  const aviso = (t) => { const e = $("stMsg"); if (!e) return; e.textContent = t; clearTimeout(tmAv); tmAv = setTimeout(() => { e.textContent = ""; }, 7000); };
  const baixar = (nome, texto, mime) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto], { type: mime || "text/plain;charset=utf-8" }));
    a.download = nome; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  const carimbo = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");

  /* ═════════ geodésia: UTM SIRGAS 2000 ⇄ geográficas (SIRGAS 2000 = GRS80, igual ao WGS84 na prática: < 1 m) ═════════ */
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EP2 = E2 / (1 - E2), K0 = 0.9996;
  const rad = Math.PI / 180;
  const zonaDe = (lon) => Math.floor((lon + 180) / 6) + 1;
  function paraUtm(lon, lat, zona) {
    const z = zona || zonaDe(lon), l0 = ((z - 1) * 6 - 180 + 3) * rad, ph = lat * rad;
    const N = A / Math.sqrt(1 - E2 * Math.sin(ph) ** 2), T = Math.tan(ph) ** 2, C = EP2 * Math.cos(ph) ** 2, Aa = Math.cos(ph) * (lon * rad - l0);
    const M = A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * ph - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * ph)
      + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * ph) - (35 * E2 ** 3 / 3072) * Math.sin(6 * ph));
    const E = K0 * N * (Aa + (1 - T + C) * Aa ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * EP2) * Aa ** 5 / 120) + 500000;
    let Nn = K0 * (M + N * Math.tan(ph) * (Aa ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * Aa ** 4 / 24 + (61 - 58 * T + T ** 2 + 600 * C - 330 * EP2) * Aa ** 6 / 720));
    if (lat < 0) Nn += 1e7;
    return { zona: z, hem: lat < 0 ? "S" : "N", E, N: Nn };
  }
  function deUtm(E, N, zona, hem) {
    const x = E - 500000, y = hem === "S" ? N - 1e7 : N, l0 = ((zona - 1) * 6 - 180 + 3) * rad;
    const M = y / K0, mu = M / (A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256));
    const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const C1 = EP2 * Math.cos(p1) ** 2, T1 = Math.tan(p1) ** 2, N1 = A / Math.sqrt(1 - E2 * Math.sin(p1) ** 2);
    const R1 = A * (1 - E2) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * K0);
    const lat = p1 - (N1 * Math.tan(p1) / R1) * (D ** 2 / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * EP2) * D ** 4 / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * EP2 - 3 * C1 ** 2) * D ** 6 / 720);
    const lon = l0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * EP2 + 24 * T1 ** 2) * D ** 5 / 120) / Math.cos(p1);
    return [lon / rad, lat / rad];
  }
  const num = (s) => parseFloat(String(s).trim().replace(/\s/g, "").replace(",", "."));
  // aceita 9°45'30.5"S | 9 45 30,5 S | -9.7585 | S 9 45.508 | 9d45m30s
  function lerAngulo(txt, eixo /* "lat" | "lon" */) {
    let t = String(txt || "").trim().toUpperCase().replace(/[−–]/g, "-");
    if (!t) return NaN;
    let sinal = 1;
    if (/[SWO]/.test(t.replace(/\d+[.,]?\d*[DMS]/g, ""))) sinal = -1;      // S, W, O (oeste)
    if (/^-/.test(t)) sinal = -1;
    const p = t.replace(/[NSEWLO]/g, " ").replace(/[°º'’′"”″]|\bD\b|\bM\b/g, " ").replace(/(\d)[DMS]/g, "$1 ").replace(/-/g, " ").replace(/,/g, ".").trim().split(/\s+/).filter(Boolean).map(Number);
    if (!p.length || p.some((x) => isNaN(x))) return NaN;
    const v = p[0] + (p[1] || 0) / 60 + (p[2] || 0) / 3600;
    const r = sinal * v;
    return Math.abs(r) <= (eixo === "lat" ? 90 : 180) ? r : NaN;
  }
  function fmtGms(v, eixo) {
    const h = eixo === "lat" ? (v < 0 ? "S" : "N") : (v < 0 ? "O" : "L");
    let a = Math.abs(v), g = Math.floor(a), m = Math.floor((a - g) * 60), s = ((a - g) * 60 - m) * 60;
    if (s >= 59.9995) { s = 0; m++; } if (m >= 60) { m = 0; g++; }
    return `${g}°${String(m).padStart(2, "0")}'${s.toFixed(3).padStart(6, "0")}"${h}`;
  }

  /* ═════════ camada própria das ferramentas + janelinhas ═════════ */
  const fonte = new ol.source.Vector();
  const estCache = {};
  const camada = new ol.layer.Vector({ source: fonte, zIndex: 49, style: (f) => {
    const cor = f.get("cor") || "#0b6bcb", t = f.getGeometry().getType(), rot = f.get("rotulo");
    const k = cor + t + (rot || "");
    if (!estCache[k]) {
      const pt = t === "Point" || t === "MultiPoint";
      estCache[k] = [new ol.style.Style({ stroke: new ol.style.Stroke({ color: cor, width: 2.2 }), fill: new ol.style.Fill({ color: cor + "30" }),
        image: new ol.style.Circle({ radius: 6, fill: new ol.style.Fill({ color: cor }), stroke: new ol.style.Stroke({ color: "#fff", width: 2 }) }),
        text: rot ? new ol.style.Text({ text: rot, font: "bold 11px Inter, Arial", offsetY: pt ? -16 : 0, fill: new ol.style.Fill({ color: "#fff" }),
          backgroundFill: new ol.style.Fill({ color: "rgba(20,30,40,.85)" }), padding: [2, 5, 2, 5] }) : undefined })];
    }
    return estCache[k];
  } });
  mapa.addLayer(camada);
  const camadaMed = mapa.getLayers().getArray().find((l) => l instanceof ol.layer.Vector && l.getZIndex() === 50);   // medições de ferramentas.js
  const addGeo = (feature) => { const f = geo.readFeature(feature); fonte.addFeature(f); return f; };
  const ajustar = (ext) => mapa.getView().fit(ext, { padding: [80, 80, 80, 380], maxZoom: 19, duration: 500 });

  const css = document.createElement("style");
  css.textContent = `
  dialog.gf { position: fixed; margin: 0; left: auto; right: 14px; top: 186px; width: 372px; max-width: calc(100vw - 24px); max-height: calc(100vh - 232px); overflow: auto;
    padding: 0; z-index: 900; font-size: .82rem; box-shadow: var(--sombra-alta, 0 8px 28px rgba(0,0,0,.28)); }
  dialog.gf.larga { width: 560px; }
  dialog.gf > header { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; background: #1f4d3a; color: #fff; position: sticky; top: 0; z-index: 2; cursor: move; }
  dialog.gf > header b { font-size: .86rem; } dialog.gf > header button { background: none; border: 0; color: #fff; font-size: 1.2rem; cursor: pointer; line-height: 1; }
  dialog.gf .gf-c { padding: 10px 12px 12px; }
  dialog.gf label { display: block; font-weight: 600; margin: 8px 0 3px; color: var(--suave); font-size: .76rem; }
  dialog.gf input, dialog.gf select, dialog.gf textarea { width: 100%; box-sizing: border-box; padding: 6px 8px; border: 1px solid var(--borda-forte); border-radius: 6px; background: var(--fundo); color: var(--texto); font: inherit; }
  dialog.gf textarea { min-height: 120px; font-family: ui-monospace, Consolas, monospace; font-size: .78rem; }
  dialog.gf .gf-l { display: flex; gap: 6px; } dialog.gf .gf-l > * { flex: 1; min-width: 0; }
  dialog.gf button.gf-b { margin: 8px 6px 0 0; padding: 6px 11px; border: 1px solid var(--borda-forte); border-radius: 6px; background: var(--painel); color: var(--texto); font: 600 .78rem inherit; cursor: pointer; }
  dialog.gf button.gf-b.p { background: var(--verde); color: #fff; border-color: var(--verde); }
  dialog.gf .gf-r { margin-top: 10px; padding: 8px 10px; border-radius: 8px; background: var(--verde-claro); line-height: 1.5; }
  dialog.gf .gf-r.erro { background: #fde8e8; color: #8a1c1c; }
  dialog.gf small { color: var(--suave); display: block; margin-top: 6px; line-height: 1.4; }
  dialog.gf table { width: 100%; border-collapse: collapse; font-size: .74rem; } dialog.gf th, dialog.gf td { border-bottom: 1px solid var(--borda); padding: 3px 5px; text-align: left; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
  dialog.gf th { position: sticky; top: 0; background: var(--painel); } dialog.gf tbody tr { cursor: pointer; } dialog.gf tbody tr:hover { background: var(--verde-claro); }
  dialog.gf .gf-tab { max-height: 340px; overflow: auto; border: 1px solid var(--borda); border-radius: 6px; }
  dialog.gf svg.gf-g { width: 100%; height: auto; background: var(--fundo); border-radius: 6px; }`;
  document.head.appendChild(css);

  const janelas = {};
  function janela(id, titulo, html, larga) {
    if (!janelas[id]) {
      const d = document.createElement("dialog");
      d.className = "gf" + (larga ? " larga" : ""); d.id = "gf-" + id;
      d.innerHTML = `<header><b>${esc(titulo)}</b><button type="button" title="Fechar" aria-label="Fechar">×</button></header><div class="gf-c">${html}</div>`;
      d.querySelector("header button").onclick = () => d.close();
      // arrastar pela barra de título
      d.querySelector("header").addEventListener("pointerdown", (e) => {
        if (e.target.closest("button")) return;
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        const mv = (ev) => { d.style.left = Math.max(0, ev.clientX - dx) + "px"; d.style.top = Math.max(0, ev.clientY - dy) + "px"; d.style.right = "auto"; };
        const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
        addEventListener("pointermove", mv); addEventListener("pointerup", up);
      });
      document.body.appendChild(d);
      janelas[id] = d;
      d.dispatchEvent(new CustomEvent("gf-criada"));
    }
    Object.entries(janelas).forEach(([k, j]) => { if (k !== id && j.open) j.close(); });   // uma janelinha por vez
    if (!janelas[id].open) janelas[id].show();
    return janelas[id];
  }
  const q = (d, s) => d.querySelector(s);
  const resultado = (d, html, erro) => { const r = q(d, ".gf-r"); r.className = "gf-r" + (erro ? " erro" : ""); r.innerHTML = html; r.hidden = false; };

  /* ═════════ 1. CONVERSOR DE COORDENADAS ═════════ */
  function conversor() {
    const d = janela("conv", "Conversor de coordenadas", `
      <label>Decimal (graus) – latitude, longitude</label>
      <div class="gf-l"><input data-k="dlat" placeholder="-9,665000"><input data-k="dlon" placeholder="-35,735000"></div>
      <label>Graus, minutos e segundos</label>
      <div class="gf-l"><input data-k="glat" placeholder="9°39'54&quot;S"><input data-k="glon" placeholder="35°44'06&quot;O"></div>
      <label>UTM SIRGAS 2000 – fuso, hemisfério, E (m), N (m)</label>
      <div class="gf-l"><input data-k="uz" placeholder="25" style="max-width:60px"><select data-k="uh" style="max-width:70px"><option>S</option><option>N</option></select><input data-k="ue" placeholder="E"><input data-k="un" placeholder="N"></div>
      <button class="gf-b p" data-a="conv">Converter</button><button class="gf-b" data-a="ponto">Do ponto marcado</button><button class="gf-b" data-a="centro">Do centro do mapa</button>
      <button class="gf-b" data-a="ir">Ir até o ponto</button><button class="gf-b" data-a="marcar">Marcar como ponto do empreendimento</button><button class="gf-b" data-a="copiar">Copiar</button>
      <div class="gf-r" hidden></div>
      <small>Digite em qualquer formato e clique em Converter. Aceita vírgula decimal, S/N/L/O (O = oeste) e sinal negativo. SIRGAS 2000 e WGS 84 diferem menos de 1 m aqui. Alagoas fica nos fusos 24S (oeste de 36°O) e 25S (leste).</small>`);
    const g = (k) => q(d, `[data-k="${k}"]`);
    const preencher = (lon, lat, zonaFixa) => {
      const u = paraUtm(lon, lat, zonaFixa);
      g("dlat").value = lat.toFixed(7).replace(".", ","); g("dlon").value = lon.toFixed(7).replace(".", ",");
      g("glat").value = fmtGms(lat, "lat"); g("glon").value = fmtGms(lon, "lon");
      g("uz").value = u.zona; g("uh").value = u.hem; g("ue").value = u.E.toFixed(2); g("un").value = u.N.toFixed(2);
      d._ll = [lon, lat];
      resultado(d, `Lat/Lon: <b>${lat.toFixed(6)}, ${lon.toFixed(6)}</b><br>UTM ${u.zona}${u.hem}: <b>E ${nf(u.E, 2)} · N ${nf(u.N, 2)}</b>`);
    };
    const converter = () => {
      let lon, lat;
      const tem = (...k) => k.every((x) => g(x).value.trim());
      if (d._ult && ["ue", "un", "uz"].includes(d._ult) && tem("ue", "un", "uz")) {
        [lon, lat] = deUtm(num(g("ue").value), num(g("un").value), parseInt(g("uz").value, 10), g("uh").value);
        if (![lon, lat].every(isFinite) || Math.abs(lat) > 90) return resultado(d, "UTM inválido: confira fuso, E e N.", true);
        return preencher(lon, lat, parseInt(g("uz").value, 10));
      }
      if (d._ult && ["glat", "glon"].includes(d._ult) && tem("glat", "glon")) { lat = lerAngulo(g("glat").value, "lat"); lon = lerAngulo(g("glon").value, "lon"); }
      else if (tem("dlat", "dlon")) { lat = lerAngulo(g("dlat").value, "lat"); lon = lerAngulo(g("dlon").value, "lon"); }
      else if (tem("glat", "glon")) { lat = lerAngulo(g("glat").value, "lat"); lon = lerAngulo(g("glon").value, "lon"); }
      else if (tem("ue", "un", "uz")) { [lon, lat] = deUtm(num(g("ue").value), num(g("un").value), parseInt(g("uz").value, 10), g("uh").value); }
      if (![lon, lat].every((v) => isFinite(v))) return resultado(d, "Não entendi a coordenada. Exemplos: -9,665 / 9°39'54\"S / E 200000 N 8930000.", true);
      preencher(lon, lat);
    };
    if (!d._ok) {
      d._ok = true;
      d.addEventListener("input", (e) => { d._ult = e.target.dataset.k; });
      d.addEventListener("click", (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
        if (a === "conv") converter();
        if (a === "ponto") { if (!estado.ponto) return resultado(d, "Marque um ponto no mapa primeiro.", true); d._ult = null; preencher(...estado.ponto); }
        if (a === "centro") { d._ult = null; const [lon, lat] = ol.proj.toLonLat(mapa.getView().getCenter()); preencher(lon, lat); }
        if (a === "ir" || a === "marcar") {
          converter(); if (!d._ll) return;
          const [lon, lat] = d._ll;
          if (a === "marcar") { definirPonto(lon, lat, "conversor"); }
          fonte.getFeatures().filter((f) => f.get("tipo") === "conversor").forEach((f) => fonte.removeFeature(f));
          addGeo({ type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: { tipo: "conversor", cor: "#c026d3", rotulo: `${lat.toFixed(5)}, ${lon.toFixed(5)}` } });
          mapa.getView().animate({ center: ol.proj.fromLonLat([lon, lat]), zoom: Math.max(mapa.getView().getZoom(), 16), duration: 500 });
        }
        if (a === "copiar") {
          converter(); if (!d._ll) return;
          const [lon, lat] = d._ll, u = paraUtm(lon, lat), t = `${lat.toFixed(6)}, ${lon.toFixed(6)} | ${fmtGms(lat, "lat")} ${fmtGms(lon, "lon")} | UTM ${u.zona}${u.hem} E ${u.E.toFixed(2)} N ${u.N.toFixed(2)}`;
          navigator.clipboard?.writeText(t).then(() => aviso("Copiado: " + t), () => aviso(t));
        }
      });
    }
    if (estado.ponto && !g("dlat").value) { d._ult = null; preencher(...estado.ponto); }
  }

  /* ═════════ 2. BUFFER (faixa) ao redor do ponto / lote / linha medida ═════════ */
  function alvosBuffer() {
    const o = [];
    if (estado.lote) o.push(["lote", "Lote (ADA)", estado.lote]);
    if (estado.ponto) o.push(["ponto", "Ponto do empreendimento", turf.point(estado.ponto)]);
    (camadaMed?.getSource().getFeatures() || []).forEach((f, i) => {
      const g = JSON.parse(new ol.format.GeoJSON().writeGeometry(f.getGeometry().clone().transform("EPSG:3857", "EPSG:4326")));
      o.push(["med" + i, `Medição ${i + 1} (${{ LineString: "linha", Polygon: "área", Point: "ponto" }[g.type] || g.type})`, turf.feature(g)]);
    });
    return o;
  }
  function calcBuffer(alvo, metros, anel) {
    const b = turf.buffer(alvo, metros, { units: "meters", steps: 32 });
    if (!b) throw new Error("não foi possível gerar o buffer");
    let poli = b, areaAlvo = 0;
    if (anel && /Polygon/.test(alvo.geometry.type)) { const dif = turf.difference(turf.featureCollection([b, alvo])); if (dif) poli = dif; areaAlvo = turf.area(alvo); }
    return { poli, area: turf.area(poli), areaTotal: turf.area(b), areaAlvo };
  }
  function bufferJanela() {
    const alvos = alvosBuffer();
    const d = janela("buf", "Buffer – faixa ao redor", `
      <label>Alvo</label><select data-k="alvo"></select>
      <label>Distância (m)</label><div class="gf-l"><select data-k="dist"><option>30</option><option>50</option><option>100</option><option>200</option><option>500</option><option value="x">outra…</option></select><input data-k="outra" type="number" min="1" step="1" placeholder="metros" hidden></div>
      <label><input type="checkbox" data-k="anel" checked style="width:auto"> Só o anel (descontar a área do lote/polígono)</label>
      <button class="gf-b p" data-a="gerar">Gerar buffer</button><button class="gf-b" data-a="limpar">Apagar buffers</button>
      <div class="gf-r" hidden></div><small>Usa projeção local (erro de borda &lt; 1 cm), medida em metros reais. O buffer fica numa camada própria e entra na exportação KML/GeoJSON.</small>`);
    const sel = q(d, '[data-k="alvo"]'); const ant = sel.value;
    sel.innerHTML = alvos.length ? alvos.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join("") : '<option value="">(marque um ponto ou desenhe o lote)</option>';
    if (ant && alvos.some((a) => a[0] === ant)) sel.value = ant;
    d._alvos = alvos;
    if (!d._ok) {
      d._ok = true;
      q(d, '[data-k="dist"]').onchange = (e) => { q(d, '[data-k="outra"]').hidden = e.target.value !== "x"; };
      d.addEventListener("click", (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (a === "limpar") { fonte.getFeatures().filter((f) => f.get("tipo") === "buffer").forEach((f) => fonte.removeFeature(f)); resultado(d, "Buffers apagados."); }
        if (a !== "gerar") return;
        const alvo = d._alvos.find((x) => x[0] === sel.value);
        if (!alvo) return resultado(d, "Não há alvo: marque o ponto, desenhe o lote ou faça uma medição.", true);
        const dv = q(d, '[data-k="dist"]').value, m = dv === "x" ? Number(q(d, '[data-k="outra"]').value) : Number(dv);
        if (!(m > 0)) return resultado(d, "Informe uma distância válida em metros.", true);
        try {
          const anel = q(d, '[data-k="anel"]').checked, r = calcBuffer(alvo[2], m, anel);
          const f = addGeo({ ...r.poli, properties: { tipo: "buffer", cor: "#e08a00", nome: `Buffer ${m} m – ${alvo[1]}`, distancia_m: m, area_ha: +(r.area / 1e4).toFixed(4),
            rotulo: `${m} m · ${nf(r.area / 1e4, 2)} ha` } });
          ajustar(f.getGeometry().getExtent());
          resultado(d, `<b>Buffer de ${nf(m, 0)} m</b> (${esc(alvo[1])})<br>Área ${anel && r.areaAlvo ? "do anel" : "total"}: <b>${nf(r.area / 1e4, 4)} ha</b> (${nf(r.area, 0)} m²)` +
            (r.areaAlvo ? `<br>Lote: ${nf(r.areaAlvo / 1e4, 4)} ha · lote + faixa: ${nf(r.areaTotal / 1e4, 4)} ha` : ""));
        } catch (err) { resultado(d, "Erro: " + esc(err.message), true); }
      });
    }
  }

  /* ═════════ 3. APP de nascente/rio sobre o lote ═════════ */
  const CL_LINHA = ["fbds_rio", "ana_fed", "ana_est", "ana_sn", "rio", "corrego"], CL_MASSA = ["fbds_massa", "ana_massa", "agua"];
  // vetor: FeatureCollection WGS84 do tema Hidrografia (temaEstado.vetor); lote: Feature Polygon/MultiPolygon
  function calcApp(vetor, lote, p) {
    const bb = turf.bbox(turf.buffer(lote, Math.max(p.rio, p.rioLargo, p.nasc, p.massa) + 20, { units: "meters" }));
    const zona = turf.bboxPolygon(bb);
    const por = { nascentes: [], rios: [], largos: [], massas: [] }, cont = { nascentes: 0, rios: 0, largos: 0, massas: 0 };
    for (const f of vetor.features) {
      const c = f.properties.classe; let tipo, m;
      if (c === "fbds_nasc") { tipo = "nascentes"; m = p.nasc; }
      else if (CL_LINHA.includes(c)) { tipo = "rios"; m = p.rio; }
      else if (c === "fbds_duplo") { tipo = "largos"; m = p.rioLargo; }
      else if (CL_MASSA.includes(c)) { tipo = "massas"; m = p.massa; }
      else continue;
      try { if (!turf.booleanIntersects(f, zona)) continue; } catch (e) { continue; }
      try { const b = turf.buffer(f, m, { units: "meters", steps: 16 }); if (b) { por[tipo].push(b); cont[tipo]++; } } catch (e) { /* geometria inválida */ }
    }
    const rot = { nascentes: "Nascentes (raio)", rios: "Cursos d'água até 10 m", largos: "Rios com mais de 10 m", massas: "Lagoas, açudes e represas" };
    const linhas = []; const todos = [];
    for (const k of Object.keys(por)) {
      if (!por[k].length) { linhas.push({ tipo: rot[k], n: 0, ha: 0 }); continue; }
      let u = por[k].length > 1 ? turf.union(turf.featureCollection(por[k])) : por[k][0];
      const i = turf.intersect(turf.featureCollection([u, lote]));
      linhas.push({ tipo: rot[k], n: cont[k], ha: i ? turf.area(i) / 1e4 : 0 });
      todos.push(...por[k]);
    }
    let total = null, haTotal = 0;
    if (todos.length) {
      const u = todos.length > 1 ? turf.union(turf.featureCollection(todos)) : todos[0];
      total = turf.intersect(turf.featureCollection([u, lote]));
      haTotal = total ? turf.area(total) / 1e4 : 0;
    }
    const haLote = turf.area(lote) / 1e4;
    return { linhas, total, haTotal, haLote, pct: haLote ? 100 * haTotal / haLote : 0, elementos: todos.length };
  }
  async function esperarTema(id, ms = 40000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (temaEstado.id === id && !temaEstado.carregando && temaEstado.vetor) return true;
      await new Promise((r) => setTimeout(r, 400));
    }
    return false;
  }
  function appJanela() {
    const d = janela("app", "APP de cursos d'água e nascentes no lote", `
      <label>Cursos d'água até 10 m de largura</label><select data-k="rio"><option value="30">30 m (art. 4º, I, a)</option></select>
      <label>Rios com mais de 10 m de largura</label><select data-k="largo"><option value="50">50 m (rio de 10 a 50 m)</option><option value="100">100 m (rio de 50 a 200 m)</option><option value="200">200 m (rio de 200 a 600 m)</option><option value="500">500 m (rio acima de 600 m)</option></select>
      <label>Nascentes</label><select data-k="nasc"><option value="50">raio de 50 m (art. 4º, IV)</option></select>
      <label>Lagoas naturais (açude ou represa artificial: faixa definida na licença; confirme no órgão)</label><select data-k="massa"><option value="50">50 m (zona rural, lagoa até 20 ha)</option><option value="100">100 m (zona rural, lagoa acima de 20 ha)</option><option value="30">30 m (zona urbana)</option></select>
      <button class="gf-b p" data-a="calc">Calcular APP no lote</button><button class="gf-b" data-a="limpar">Apagar resultado</button>
      <div class="gf-r" hidden></div>
      <small>Usa a hidrografia carregada no mapa (FBDS, ANA e OpenStreetMap) e a faixa da Lei 12.651/2012, art. 4º (I, II e IV). É um cálculo de triagem para o estudo: a largura real do rio, a lagoa em zona urbana ou rural e áreas úmidas (veredas, manguezal) devem ser conferidos pelo técnico e em campo. Precisa do lote desenhado.</small>`);
    if (!d._ok) {
      d._ok = true;
      d.addEventListener("click", async (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (a === "limpar") { fonte.getFeatures().filter((f) => f.get("tipo") === "app").forEach((f) => fonte.removeFeature(f)); resultado(d, "Resultado apagado."); }
        if (a !== "calc") return;
        if (!estado.lote) return resultado(d, "Desenhe ou importe o lote (ADA) primeiro: botão \"Desenhar lote\" na aba Início.", true);
        if (temaEstado.id !== "hidrografia" || !temaEstado.vetor) {
          resultado(d, "Carregando a hidrografia do entorno…");
          const r = document.querySelector('input[name="modelo"][value="hidrografia"]'); r?.click(); r?.dispatchEvent(new Event("change", { bubbles: true }));
          mapa.getView().fit(ol.proj.transformExtent(turf.bbox(estado.lote), "EPSG:4326", "EPSG:3857"), { padding: [60, 60, 60, 60], maxZoom: 17, duration: 0 });
          if (!(await esperarTema("hidrografia"))) return resultado(d, "A hidrografia não carregou agora (serviços FBDS/ANA/OSM sem resposta). Tente de novo.", true);
        }
        const v = (k) => Number(q(d, `[data-k="${k}"]`).value);
        try {
          const r = calcApp(temaEstado.vetor, estado.lote, { rio: v("rio"), rioLargo: v("largo"), nasc: v("nasc"), massa: v("massa") });
          fonte.getFeatures().filter((f) => f.get("tipo") === "app").forEach((f) => fonte.removeFeature(f));
          if (r.total) addGeo({ ...r.total, properties: { tipo: "app", cor: "#d62828", nome: "APP sobre o lote", area_ha: +r.haTotal.toFixed(4), rotulo: `APP ${nf(r.haTotal, 2)} ha` } });
          resultado(d, `<b>APP sobre o lote: ${nf(r.haTotal, 4)} ha</b> (${nf(r.pct, 1)}% de ${nf(r.haLote, 2)} ha)<br>` +
            r.linhas.map((l) => `${esc(l.tipo)}: ${l.n} elem. → ${nf(l.ha, 4)} ha`).join("<br>") +
            (r.elementos ? "" : "<br>Nenhum curso d'água, nascente ou lagoa mapeado perto do lote."));
        } catch (err) { resultado(d, "Erro no cálculo: " + esc(err.message), true); }
      });
    }
  }

  /* ═════════ 4. PERFIL DE ELEVAÇÃO (Open-Meteo, Copernicus 90 m, grátis, CORS aberto) ═════════ */
  async function elevacoes(pts) {
    const out = [];
    for (let i = 0; i < pts.length; i += 100) {
      const c = pts.slice(i, i + 100);
      const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${c.map((p) => p[1].toFixed(6)).join(",")}&longitude=${c.map((p) => p[0].toFixed(6)).join(",")}`);
      if (!r.ok) throw new Error("Open-Meteo respondeu " + r.status);
      out.push(...(await r.json()).elevation);
    }
    return out;
  }
  async function calcPerfil(coords, n) {
    const linha = turf.lineString(coords), km = turf.length(linha, { units: "kilometers" });
    if (km <= 0) throw new Error("linha sem comprimento");
    n = Math.max(2, Math.min(n || Math.ceil(km * 1000 / 30) + 1, 100));
    const pts = [];
    for (let i = 0; i < n; i++) pts.push(turf.along(linha, km * i / (n - 1), { units: "kilometers" }).geometry.coordinates);
    const z = await elevacoes(pts);
    const dist = pts.map((_, i) => km * 1000 * i / (n - 1));
    let sobe = 0, desce = 0;
    for (let i = 1; i < z.length; i++) { const dz = z[i] - z[i - 1]; if (dz > 0) sobe += dz; else desce -= dz; }
    return { pts, z, dist, km, min: Math.min(...z), max: Math.max(...z), sobe, desce, decl: (z.at(-1) - z[0]) / (km * 1000) * 100 };
  }
  function svgPerfil(p) {
    const W = 520, H = 190, L = 44, R = 8, T = 10, B = 24, dz = Math.max(p.max - p.min, 1), x = (d) => L + (d / (p.km * 1000)) * (W - L - R), y = (e) => T + (1 - (e - p.min) / dz) * (H - T - B);
    const pts = p.z.map((e, i) => `${x(p.dist[i]).toFixed(1)},${y(e).toFixed(1)}`).join(" ");
    return `<svg class="gf-g" viewBox="0 0 ${W} ${H}"><polygon points="${L},${H - B} ${pts} ${x(p.km * 1000).toFixed(1)},${H - B}" fill="rgba(31,77,58,.25)" stroke="none"/>
      <polyline points="${pts}" fill="none" stroke="#1f7a4d" stroke-width="2"/>
      <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#888"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#888"/>
      <text x="${L - 4}" y="${T + 8}" font-size="10" text-anchor="end" fill="currentColor">${Math.round(p.max)} m</text><text x="${L - 4}" y="${H - B}" font-size="10" text-anchor="end" fill="currentColor">${Math.round(p.min)} m</text>
      <text x="${L}" y="${H - 8}" font-size="10" fill="currentColor">0</text><text x="${W - R}" y="${H - 8}" font-size="10" text-anchor="end" fill="currentColor">${nf(p.km * 1000, 0)} m</text>
      <line id="gf-cur" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="#d62828" stroke-dasharray="3 3" visibility="hidden"/></svg>`;
  }
  const fonteDraw = new ol.source.Vector();
  function perfilJanela() {
    const d = janela("perf", "Perfil de elevação", `
      <button class="gf-b p" data-a="desenhar">Desenhar linha no mapa</button><button class="gf-b" data-a="usar">Usar última linha medida</button>
      <div class="gf-r" hidden></div><div data-k="graf"></div><div data-k="leitura" style="font-size:.76rem;margin-top:4px"></div>
      <button class="gf-b" data-a="csv" hidden>Baixar CSV</button>
      <small>Clique no mapa para marcar os pontos da linha e dê duplo clique para terminar. A altitude vem do modelo Copernicus de 90 m (Open-Meteo): serve para ver o relevo, não substitui levantamento topográfico.</small>`, true);
    if (d._ok) return;
    d._ok = true;
    const rodar = async (coords) => {
      resultado(d, "Consultando as altitudes…");
      try {
        const p = await calcPerfil(coords); d._p = p;
        q(d, '[data-k="graf"]').innerHTML = svgPerfil(p); q(d, '[data-a="csv"]').hidden = false;
        resultado(d, `Extensão <b>${nf(p.km * 1000, 0)} m</b> · altitude ${nf(p.min, 0)} a ${nf(p.max, 0)} m · desnível ${nf(p.max - p.min, 0)} m<br>Subida acumulada ${nf(p.sobe, 0)} m · descida ${nf(p.desce, 0)} m · declividade média entre as pontas ${nf(p.decl, 1)}%`);
        const svgEl = q(d, "svg.gf-g"), cur = q(d, "#gf-cur");
        svgEl.onmousemove = (e) => {
          const r = svgEl.getBoundingClientRect(), fx = ((e.clientX - r.left) / r.width) * 520, i = Math.max(0, Math.min(p.z.length - 1, Math.round(((fx - 44) / (520 - 52)) * (p.z.length - 1))));
          cur.setAttribute("x1", 44 + (i / (p.z.length - 1)) * (520 - 52)); cur.setAttribute("x2", 44 + (i / (p.z.length - 1)) * (520 - 52)); cur.setAttribute("visibility", "visible");
          q(d, '[data-k="leitura"]').textContent = `${nf(p.dist[i], 0)} m do início: ${nf(p.z[i], 0)} m de altitude · ${p.pts[i][1].toFixed(5)}, ${p.pts[i][0].toFixed(5)}`;
          fonteDraw.clear(); fonteDraw.addFeature(geo.readFeature(turf.point(p.pts[i])));
        };
      } catch (err) { resultado(d, "Não consegui as altitudes: " + esc(err.message), true); }
    };
    d._rodar = rodar;
    mapa.addLayer(new ol.layer.Vector({ source: fonteDraw, zIndex: 60, style: new ol.style.Style({ image: new ol.style.Circle({ radius: 6, fill: new ol.style.Fill({ color: "#d62828" }), stroke: new ol.style.Stroke({ color: "#fff", width: 2 }) }) }) }));
    let inter = null;
    d.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "desenhar") {
        if (inter) mapa.removeInteraction(inter);
        window.ferramentaAtiva = true;
        resultado(d, "Clique no mapa para marcar a linha; duplo clique termina.");
        inter = new ol.interaction.Draw({ source: fonte, type: "LineString" });
        inter.on("drawend", (ev) => {
          ev.feature.setProperties({ tipo: "perfil", cor: "#7c3aed", rotulo: "Perfil" });
          mapa.removeInteraction(inter); inter = null;
          setTimeout(() => { window.ferramentaAtiva = false; }, 300);
          rodar(JSON.parse(new ol.format.GeoJSON().writeGeometry(ev.feature.getGeometry().clone().transform("EPSG:3857", "EPSG:4326"))).coordinates);
        });
        mapa.addInteraction(inter);
      }
      if (a === "usar") {
        const ls = (camadaMed?.getSource().getFeatures() || []).filter((f) => f.getGeometry().getType() === "LineString");
        if (!ls.length) return resultado(d, "Não há linha medida. Use Ferramentas → Distância ou \"Desenhar linha\".", true);
        rodar(JSON.parse(new ol.format.GeoJSON().writeGeometry(ls.at(-1).getGeometry().clone().transform("EPSG:3857", "EPSG:4326"))).coordinates);
      }
      if (a === "csv" && d._p) {
        const p = d._p;
        baixar(`perfil_elevacao_${carimbo()}.csv`, "﻿distancia_m;latitude;longitude;altitude_m\n" + p.z.map((z, i) => [p.dist[i].toFixed(1), p.pts[i][1].toFixed(6), p.pts[i][0].toFixed(6), z].join(";").replace(/\./g, ",")).join("\n"), "text/csv;charset=utf-8");
      }
    });
    d.addEventListener("close", () => { if (inter) { mapa.removeInteraction(inter); inter = null; window.ferramentaAtiva = false; } fonteDraw.clear(); });
  }

  /* ═════════ 5. IMPORTAR PONTOS (colar texto ou CSV) ═════════ */
  function celulas(linha) {
    if (/[;\t]/.test(linha)) return linha.split(/[;\t]/).map((s) => s.trim());
    if (/\d,\d/.test(linha) && /\s/.test(linha.trim()) && !/\d,\s/.test(linha)) return linha.trim().split(/\s+/);   // "-9,75 -36,66"
    if (linha.includes(",")) return linha.split(",").map((s) => s.trim());
    return linha.trim().split(/\s+/);
  }
  function parsePontos(texto, zonaPadrao, hemPadrao) {
    const linhas = texto.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
    const pontos = [], erros = []; let cab = null, trocados = 0;
    linhas.forEach((l, idx) => {
      let c = celulas(l);
      const ehNum = (s) => !isNaN(num(s)) || !isNaN(lerAngulo(s, "lon"));
      if (!cab && idx === 0 && /[a-zA-Z]{3,}/.test(l) && !(c.length >= 2 && c.every((s) => /^\s*[\d.,°'"\sNSLOWE-]+$/i.test(s)))) { cab = c.map((s) => s.toLowerCase()); return; }
      let lat, lon, nome = "", props = {};
      if (cab) {
        const ix = (re) => cab.findIndex((h) => re.test(h));
        const ilat = ix(/^(lat|latitude|y|norte|north)/), ilon = ix(/^(lon|long|longitude|x|este|leste|east)/), inom = ix(/(nome|name|id|ponto|descri|rotulo|label)/);
        const ie = ix(/^(utm[_ ]?e|easting|e)$/), inn = ix(/^(utm[_ ]?n|northing|n)$/);
        cab.forEach((h, k) => { if (c[k] !== undefined) props[h] = c[k]; });
        if (inom >= 0) nome = c[inom] || "";
        if (ie >= 0 && inn >= 0) { const E = num(c[ie]), N = num(c[inn]); [lon, lat] = deUtm(E, N, zonaPadrao, hemPadrao); }
        else if (ilat >= 0 && ilon >= 0) { lat = lerAngulo(c[ilat], "lat"); lon = lerAngulo(c[ilon], "lon"); if (Math.abs(num(c[ilon])) > 1000 && Math.abs(num(c[ilat])) > 1000) [lon, lat] = deUtm(num(c[ilon]), num(c[ilat]), zonaPadrao, hemPadrao); }
        else { erros.push(`linha ${idx + 1}: cabeçalho sem colunas de latitude/longitude`); return; }
      } else {
        // sem cabeçalho: nome opcional antes ou depois dos dois números
        let a = c.findIndex(ehNum), b = a >= 0 ? c.findIndex((s, k) => k > a && ehNum(s)) : -1;
        // GMS digitado com espaços ("9 39 54 S, 35 44 06 O") fica numa só célula: já tratado pelo split por vírgula
        if (a < 0 || b < 0) { erros.push(`linha ${idx + 1}: não achei duas coordenadas`); return; }
        const va = num(c[a]), vb = num(c[b]);
        nome = c.filter((_, k) => k !== a && k !== b).join(" ");
        if (Math.abs(va) > 1000 && Math.abs(vb) > 1000) { [lon, lat] = deUtm(va, vb, zonaPadrao, hemPadrao); }
        else { lat = lerAngulo(c[a], "lat"); lon = lerAngulo(c[b], "lon"); }
      }
      if (![lon, lat].every(isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180) { erros.push(`linha ${idx + 1}: coordenada inválida`); return; }
      // lat/lon trocados (comum): Brasil tem |lat| < 34 e |lon| > 34
      if (Math.abs(lat) > 34 && Math.abs(lon) < 34 && Math.abs(lat) <= 75) { [lat, lon] = [lon, lat]; trocados++; }
      pontos.push({ nome: nome || `P${pontos.length + 1}`, lat, lon, props });
    });
    return { pontos, erros, trocados };
  }
  function importarJanela() {
    const d = janela("imp", "Importar pontos (colar ou CSV)", `
      <label>Cole as coordenadas (uma por linha) ou escolha um arquivo CSV/TXT</label>
      <textarea data-k="txt" placeholder="nome;latitude;longitude&#10;P1;-9,665;-35,735&#10;P2;9°39'54&quot;S;35°44'06&quot;O&#10;-9.66, -35.73&#10;ou UTM:  P3 200000 8930000"></textarea>
      <input type="file" data-k="arq" accept=".csv,.txt,.tsv" style="margin-top:6px">
      <label>Se vier em UTM: fuso e hemisfério</label><div class="gf-l"><input data-k="z" value="25" style="max-width:70px"><select data-k="h" style="max-width:80px"><option>S</option><option>N</option></select></div>
      <button class="gf-b p" data-a="imp">Marcar no mapa</button><button class="gf-b" data-a="limpar">Apagar pontos importados</button>
      <div class="gf-r" hidden></div><small>Aceita decimal (vírgula ou ponto), graus-minutos-segundos e UTM; separador ; , tab ou espaço; cabeçalho opcional (nome, lat, lon / x, y / utm_e, utm_n). Se latitude e longitude vierem trocadas, eu inverto e aviso.</small>`);
    if (d._ok) return;
    d._ok = true;
    const z0 = zonaDe(ol.proj.toLonLat(mapa.getView().getCenter())[0]); q(d, '[data-k="z"]').value = z0;
    q(d, '[data-k="arq"]').onchange = (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { q(d, '[data-k="txt"]').value = String(r.result).replace(/^﻿/, ""); }; r.readAsText(f, "utf-8"); };
    d.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "limpar") { fonte.getFeatures().filter((f) => f.get("tipo") === "importado").forEach((f) => fonte.removeFeature(f)); resultado(d, "Pontos importados apagados."); }
      if (a !== "imp") return;
      const r = parsePontos(q(d, '[data-k="txt"]').value, parseInt(q(d, '[data-k="z"]').value, 10) || 24, q(d, '[data-k="h"]').value);
      if (!r.pontos.length) return resultado(d, "Nenhum ponto válido." + (r.erros.length ? "<br>" + r.erros.slice(0, 5).map(esc).join("<br>") : ""), true);
      const fs = r.pontos.map((p) => addGeo({ type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] }, properties: { ...p.props, tipo: "importado", cor: "#0b6bcb", nome: p.nome, rotulo: p.nome } }));
      const ext = ol.extent.createEmpty(); fs.forEach((f) => ol.extent.extend(ext, f.getGeometry().getExtent()));
      fs.length === 1 ? mapa.getView().animate({ center: ol.extent.getCenter(ext), zoom: 17, duration: 500 }) : ajustar(ext);
      resultado(d, `<b>${r.pontos.length} ponto(s)</b> marcado(s).` + (r.trocados ? `<br>Latitude/longitude estavam trocadas em ${r.trocados} linha(s); inverti.` : "") +
        (r.erros.length ? `<br>${r.erros.length} linha(s) ignorada(s):<br>${r.erros.slice(0, 5).map(esc).join("<br>")}` : ""));
    });
  }

  /* ═════════ 6. EXPORTAR desenhos e medições em GeoJSON / KML ═════════ */
  function coletar() {
    const fs = [];
    if (estado.ponto) fs.push(turf.point(estado.ponto, { nome: "Ponto do empreendimento", tipo: "ponto", cor: "#d62828" }));
    if (estado.lote) fs.push(turf.feature(estado.lote.geometry, { nome: "Lote (ADA)", tipo: "lote", cor: "#1f7a4d", area_ha: +(turf.area(estado.lote) / 1e4).toFixed(4) }));
    (camadaMed?.getSource().getFeatures() || []).forEach((f, i) => {
      const g = JSON.parse(new ol.format.GeoJSON().writeGeometry(f.getGeometry().clone().transform("EPSG:3857", "EPSG:4326")));
      const p = { nome: `Medição ${i + 1}`, tipo: "medicao", cor: "#ff00aa", descricao: (f.get("rotulo") || "").replace(/\n/g, " | ") };
      if (g.type === "LineString") p.comprimento_m = +turf.length(turf.feature(g), { units: "meters" }).toFixed(2);
      if (g.type === "Polygon") p.area_ha = +(turf.area(turf.feature(g)) / 1e4).toFixed(4);
      fs.push(turf.feature(g, p));
    });
    fonte.getFeatures().forEach((f) => {
      const g = JSON.parse(new ol.format.GeoJSON().writeGeometry(f.getGeometry().clone().transform("EPSG:3857", "EPSG:4326")));
      const { geometry, ...p } = f.getProperties(); fs.push(turf.feature(g, { nome: p.nome || p.rotulo || p.tipo, ...p }));
    });
    return turf.featureCollection(fs);
  }
  const kmlCor = (hex, a = "ff") => { const h = (hex || "#0b6bcb").replace("#", ""); return a + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2); };
  const kmlCoords = (cs) => cs.map((c) => `${c[0].toFixed(7)},${c[1].toFixed(7)},0`).join(" ");
  function kmlGeom(g) {
    const poly = (r) => `<Polygon><outerBoundaryIs><LinearRing><coordinates>${kmlCoords(r[0])}</coordinates></LinearRing></outerBoundaryIs>` +
      r.slice(1).map((h) => `<innerBoundaryIs><LinearRing><coordinates>${kmlCoords(h)}</coordinates></LinearRing></innerBoundaryIs>`).join("") + "</Polygon>";
    switch (g.type) {
      case "Point": return `<Point><coordinates>${kmlCoords([g.coordinates])}</coordinates></Point>`;
      case "LineString": return `<LineString><tessellate>1</tessellate><coordinates>${kmlCoords(g.coordinates)}</coordinates></LineString>`;
      case "Polygon": return poly(g.coordinates);
      case "MultiPolygon": return `<MultiGeometry>${g.coordinates.map(poly).join("")}</MultiGeometry>`;
      case "MultiLineString": return `<MultiGeometry>${g.coordinates.map((l) => `<LineString><coordinates>${kmlCoords(l)}</coordinates></LineString>`).join("")}</MultiGeometry>`;
      case "MultiPoint": return `<MultiGeometry>${g.coordinates.map((c) => `<Point><coordinates>${kmlCoords([c])}</coordinates></Point>`).join("")}</MultiGeometry>`;
      default: return "";
    }
  }
  function paraKml(fc, nome) {
    const pm = fc.features.map((f) => {
      const p = f.properties || {}, dados = Object.entries(p).filter(([k, v]) => !["cor"].includes(k) && v !== null && typeof v !== "object").map(([k, v]) => `<Data name="${esc(k)}"><value>${esc(v)}</value></Data>`).join("");
      return `<Placemark><name>${esc(p.nome || p.rotulo || p.tipo || "Feição")}</name><Style><LineStyle><color>${kmlCor(p.cor)}</color><width>3</width></LineStyle><PolyStyle><color>${kmlCor(p.cor, "55")}</color></PolyStyle>` +
        `<IconStyle><color>${kmlCor(p.cor)}</color></IconStyle></Style><ExtendedData>${dados}</ExtendedData>${kmlGeom(f.geometry)}</Placemark>`;
    }).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(nome)}</name>\n${pm}\n</Document></kml>`;
  }
  function exportarJanela() {
    const d = janela("exp", "Exportar desenhos e medições", `
      <div class="gf-r" data-k="resumo"></div>
      <button class="gf-b p" data-a="kml">Baixar KML (Google Earth)</button><button class="gf-b p" data-a="geojson">Baixar GeoJSON (QGIS)</button>
      <small>Inclui o ponto do empreendimento, o lote, as medições de distância e área e o que as outras ferramentas desenharam (buffers, APP, pontos importados, perfil). O arquivo sai em SIRGAS 2000/WGS 84 (graus), pronto para QGIS e Google Earth.</small>`);
    const atual = () => { const fc = coletar(); const c = {}; fc.features.forEach((f) => { c[f.properties.tipo] = (c[f.properties.tipo] || 0) + 1; }); return [fc, c]; };
    const resumo = () => { const [fc, c] = atual(); q(d, '[data-k="resumo"]').innerHTML = fc.features.length ? `<b>${fc.features.length} feição(ões)</b>: ` + Object.entries(c).map(([k, v]) => `${v} ${esc(k)}`).join(", ") : "Nada para exportar ainda: marque o ponto, desenhe o lote ou faça medições."; };
    resumo();
    if (d._ok) return;
    d._ok = true;
    d.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
      resumo(); const fc = atual()[0];
      if (!fc.features.length) return;
      if (a === "geojson") baixar(`geomapa_${carimbo()}.geojson`, JSON.stringify(fc, null, 1), "application/geo+json");
      if (a === "kml") baixar(`geomapa_${carimbo()}.kml`, paraKml(fc, "GeoMapa " + new Date().toLocaleDateString("pt-BR")), "application/vnd.google-earth.kml+xml");
      aviso("Arquivo gerado: " + fc.features.length + " feição(ões).");
    });
  }

  /* ═════════ 7. TABELA DE ATRIBUTOS do tema atual + CSV ═════════ */
  function linhasTabela() {
    const fc = temaEstado.vetor; if (!fc?.features?.length) return null;
    const ocultas = ["cor", "classe"];
    const cols = [];
    fc.features.forEach((f) => Object.keys(f.properties || {}).forEach((k) => { if (!ocultas.includes(k) && !cols.includes(k)) cols.push(k); }));
    const linhas = fc.features.map((f) => {
      const g = f.geometry.type, p = f.properties || {};
      let extra;
      try {
        const c = turf.pointOnFeature(f).geometry.coordinates;
        extra = { geometria: g, longitude: +c[0].toFixed(6), latitude: +c[1].toFixed(6),
          medida: /Polygon/.test(g) ? `${(turf.area(f) / 1e4).toFixed(4)} ha` : /Line/.test(g) ? `${turf.length(f, { units: "meters" }).toFixed(1)} m` : "" };
      } catch (e) { extra = { geometria: g, longitude: "", latitude: "", medida: "" }; }
      return { ...Object.fromEntries(cols.map((k) => [k, p[k] !== null && typeof p[k] === "object" ? JSON.stringify(p[k]) : p[k] ?? ""])), ...extra, _f: f };
    });
    return { cols: [...cols, "geometria", "medida", "latitude", "longitude"], linhas };
  }
  function tabelaJanela() {
    const t = linhasTabela();
    const d = janela("tab", "Tabela de atributos – " + (temaEstado.id || "tema"), `<div data-k="corpo"></div><button class="gf-b p" data-a="csv">Baixar CSV</button><button class="gf-b" data-a="atualizar">Atualizar</button>
      <small>Mostra as feições vetoriais do tema aberto (hidrografia, áreas protegidas, CAR, entorno, geologia…). Clique numa linha para ir até a feição.</small>`, true);
    d.querySelector("header b").textContent = "Tabela de atributos – " + (TEMAS?.[temaEstado.id]?.nome || temaEstado.id || "tema");
    const desenhar = () => {
      const tb = linhasTabela(); d._t = tb;
      q(d, '[data-k="corpo"]').innerHTML = !tb ? `<div class="gf-r erro">O tema aberto não tem feições vetoriais para listar. Abra Hidrografia, Áreas protegidas, Imóveis CAR, Entorno ou outro tema vetorial e aguarde carregar.</div>`
        : `<div>${tb.linhas.length} feição(ões)${tb.linhas.length > 300 ? " (mostrando 300; o CSV leva todas)" : ""}</div><div class="gf-tab"><table><thead><tr>${tb.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>` +
          tb.linhas.slice(0, 300).map((l, i) => `<tr data-i="${i}">${tb.cols.map((c) => `<td title="${esc(l[c])}">${esc(l[c])}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>";
    };
    desenhar();
    if (d._ok) return;
    d._ok = true;
    d.addEventListener("click", (e) => {
      const tr = e.target.closest("tbody tr");
      if (tr && d._t) { const f = d._t.linhas[+tr.dataset.i]._f; ajustar(ol.proj.transformExtent(turf.bbox(f), "EPSG:4326", "EPSG:3857")); return; }
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "atualizar") desenhar();
      if (a === "csv" && d._t) {
        const tb = d._t, cel = (v) => { const s = String(v ?? "").replace(/\./g, (m, i, str) => (/^-?\d+\.\d+$/.test(str) ? "," : m)); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
        baixar(`tabela_${temaEstado.id || "tema"}_${carimbo()}.csv`, "﻿" + tb.cols.join(";") + "\n" + tb.linhas.map((l) => tb.cols.map((c) => cel(l[c])).join(";")).join("\n"), "text/csv;charset=utf-8");
      }
    });
  }

  /* ═════════ registro na faixa "Ferramentas" ═════════ */
  const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const icones = {
    conv: '<path d="M4 8h13l-3-3M20 16H7l3 3"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    buf: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="10" stroke-dasharray="3 2"/>',
    app: '<path d="M3 17c4-2 6 2 9 0s5-3 9-1"/><path d="M4 9l5-5 5 4 6-3v10"/><path d="M12 12v2" />',
    perfil: '<path d="M3 20h18"/><path d="M3 15l5-6 4 4 4-7 5 8"/>',
    imp: '<path d="M12 3v12M8 11l4 4 4-4"/><path d="M5 17v3h14v-3"/><circle cx="12" cy="7" r="1" fill="currentColor"/>',
    exp: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 13v7h14v-7"/>',
    tab: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  };
  const itens = [
    ["Conversor", "conv", conversor, "g"], ["Buffer", "buf", bufferJanela, "g"], ["APP no lote", "app", appJanela, "g"], ["Perfil de elevação", "perfil", perfilJanela, "g"],
    ["Importar pontos", "imp", importarJanela, "g"], ["Exportar KML / GeoJSON", "exp", exportarJanela, "g"], ["Tabela do tema", "tab", tabelaJanela, "g"],
  ];
  const grupos = [{ nome: "Geoprocessamento", itens: itens.slice(0, 4) }, { nome: "Dados", itens: itens.slice(4) }];
  function registrar() {
    const painel = document.querySelector('.faixa-painel[data-painel="ferr"]');
    if (!painel || painel.querySelector("[data-gf]")) return;
    grupos.forEach((g) => {
      const div = document.createElement("div");
      div.className = "fgrupo"; div.dataset.gf = "1";
      div.innerHTML = `<div class="fitens">${g.itens.map(([rot, ic, , tam], j) => `<button type="button" class="fbtn ${tam === "g" ? "grande" : ""}" data-gfi="${j}" title="${esc(rot)}">${svg(icones[ic])}<span>${esc(rot)}</span></button>`).join("")}</div><div class="fnome">${g.nome}</div>`;
      div.addEventListener("click", (e) => {
        const b = e.target.closest(".fbtn"); if (!b) return;
        e.stopPropagation();   // ferramentas.js usaria ABAS.find(data-a); aqui o clique é nosso
        try { g.itens[+b.dataset.gfi][2](); } catch (err) { console.error(err); aviso("Erro na ferramenta: " + err.message); }
      });
      painel.appendChild(div);
    });
  }
  window.GeoFerr = { registrar, itens, icones, conversor, bufferJanela, appJanela, perfilJanela, importarJanela, exportarJanela, tabelaJanela,
    paraUtm, deUtm, lerAngulo, fmtGms, parsePontos, calcBuffer, calcApp, calcPerfil, coletar, paraKml, linhasTabela, camada, fonte };
  registrar();
})();
