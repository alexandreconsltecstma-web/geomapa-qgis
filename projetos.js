/* GeoMapa – abrir projetos e camadas do QGIS no navegador.
   Aceita: projeto .qgz/.qgs (de preferência num .zip com a pasta do projeto), shapefile em .zip, GeoJSON, KML/KMZ.
   Do projeto lê: camadas vetoriais (shp, geojson, kml), cores (símbolo único, categorizado e graduado), rótulos,
   visibilidade e ordem; fundos XYZ e WMS. Nada é enviado a servidor: tudo é lido aqui. */
"use strict";

const PROJ = { camadas: [], seq: 0 };
const grupoProjeto = new ol.layer.Group({ layers: [] });
mapa.getLayers().insertAt(mapa.getLayers().getArray().indexOf(grupoTema) + 1, grupoProjeto);

const LIB_PROJ = { shp: "https://cdnjs.cloudflare.com/ajax/libs/shpjs/4.0.4/shp.min.js", proj4: "https://cdnjs.cloudflare.com/ajax/libs/proj4js/2.9.2/proj4.js" };
const libProj = {};
const carregar = (n) => libProj[n] ||= new Promise((ok, erro) => { const s = document.createElement("script"); s.src = LIB_PROJ[n]; s.onload = ok;
  s.onerror = () => { libProj[n] = null; s.remove(); erro(new Error(`não carregou ${n} (sem internet?); tente de novo`)); }; document.head.appendChild(s); });

// SIRGAS 2000 / UTM (fusos 18S a 25S) e geográficas, para GeoJSON exportado em projeção
async function reprojetarSeNecessario(gj) {
  const nome = gj.crs?.properties?.name || "";
  const cod = (nome.match(/EPSG:{1,2}(\d+)/) || [])[1];
  if (!cod || ["4326", "4674", "CRS84"].includes(cod)) return gj;
  const n = Number(cod);
  if (!(n >= 31978 && n <= 31985)) throw new Error(`sistema de coordenadas EPSG:${cod} não suportado aqui (exporte em EPSG:4326 ou SIRGAS 2000 / UTM)`);
  await carregar("proj4");
  const fuso = n - 31960, def = `+proj=utm +zone=${fuso} +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs`;
  const conv = (c) => (typeof c[0] === "number" ? proj4(def, "WGS84", c.slice(0, 2)) : c.map(conv));
  for (const f of gj.features || []) if (f.geometry) f.geometry.coordinates = conv(f.geometry.coordinates);
  delete gj.crs;
  return gj;
}

/* ── estilo lido do projeto ────────────────────────────────────────── */
const corQgis = (v) => { const n = String(v || "").split(",").slice(0, 4).map(Number); return n.length >= 3 && n.every((x) => !isNaN(x)) ? `rgba(${n[0]},${n[1]},${n[2]},${((n[3] ?? 255) / 255).toFixed(2)})` : null; };
function propSimbolo(sym, chaves) {
  const camada = sym?.querySelector("layer");
  if (!camada) return null;
  for (const k of chaves) {
    const o = camada.querySelector(`Option[name="${k}"]`)?.getAttribute("value") ?? camada.querySelector(`prop[k="${k}"]`)?.getAttribute("v");
    if (o) return corQgis(o);
  }
  return null;
}
function lerEstilo(ml) {
  const r = ml.querySelector("renderer-v2");
  const simbolos = {};
  r?.querySelectorAll(":scope > symbols > symbol").forEach((s) => { simbolos[s.getAttribute("name")] = { fill: propSimbolo(s, ["color"]), stroke: propSimbolo(s, ["outline_color", "line_color", "color"]) }; });
  const est = { tipo: r?.getAttribute("type") || "singleSymbol", attr: r?.getAttribute("attr") || "", classes: [] };
  if (est.tipo === "categorizedSymbol") r.querySelectorAll(":scope > categories > category").forEach((c) => est.classes.push({ valor: c.getAttribute("value"), rotulo: c.getAttribute("label") || c.getAttribute("value"), ...simbolos[c.getAttribute("symbol")] }));
  else if (est.tipo === "graduatedSymbol") r.querySelectorAll(":scope > ranges > range").forEach((c) => est.classes.push({ min: Number(c.getAttribute("lower")), max: Number(c.getAttribute("upper")), rotulo: c.getAttribute("label"), ...simbolos[c.getAttribute("symbol")] }));
  else est.unico = simbolos["0"] || Object.values(simbolos)[0] || null;
  const lab = ml.getAttribute("labelsEnabled") === "1" || ml.querySelector("labeling[type=simple]") ? ml.querySelector("labeling text-style")?.getAttribute("fieldName") : null;
  est.rotuloCampo = lab && /^[\w ]+$/.test(lab) ? lab : null;
  return est;
}
const PALETA = ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#46f0f0", "#f032e6", "#bcf60c", "#008080", "#9a6324"];
function classeDe(c, props) {
  const e = c.estilo;
  if (e?.tipo === "categorizedSymbol") { const v = String(props[e.attr] ?? ""); return e.classes.find((x) => String(x.valor) === v) || e.classes.find((x) => x.valor === "" || x.valor === null) || null; }
  if (e?.tipo === "graduatedSymbol") { const v = Number(props[e.attr]); return e.classes.find((x) => v >= x.min && v <= x.max) || null; }
  return e?.unico || null;
}
function coresDe(c, props) {
  const k = classeDe(c, props) || {};
  const base = c.cor;
  return { fill: k.fill || (c.geom === "linha" ? null : base.replace(/,\s*[\d.]+\)$/, ",0.35)")), stroke: k.stroke || k.fill || base, rotulo: k.rotulo || c.nome };
}
function estiloCamada(c) {
  const cache = {};
  return (f) => {
    const p = f.getProperties(), cor = coresDe(c, p), gt = f.getGeometry()?.getType() || "";
    const k = `${cor.fill}|${cor.stroke}|${gt}|${K}`;
    if (!cache[k]) cache[k] = /Point/.test(gt)
      ? new ol.style.Style({ image: new ol.style.Circle({ radius: 5 * K, fill: new ol.style.Fill({ color: cor.fill || cor.stroke }), stroke: new ol.style.Stroke({ color: "#fff", width: 1.4 * K }) }) })
      : new ol.style.Style({ fill: /Polygon/.test(gt) ? new ol.style.Fill({ color: cor.fill || "rgba(0,0,0,0)" }) : undefined,
          stroke: new ol.style.Stroke({ color: cor.stroke || "#333", width: (/Line/.test(gt) ? 2.2 : 1.6) * K }) });
    const campo = c.estilo?.rotuloCampo, txt = campo && p[campo] != null ? String(p[campo]) : "";
    if (!txt || mapa.getView().getResolution() / K > 30) return cache[k];
    return [cache[k], new ol.style.Style({ text: new ol.style.Text({ text: txt, font: `${Math.round(10 * K)}px Arial`, overflow: false, placement: /Line/.test(gt) ? "line" : "point",
      fill: new ol.style.Fill({ color: "#222" }), stroke: new ol.style.Stroke({ color: "#fff", width: 3 * K }) }) })];
  };
}

/* ── leitura dos arquivos ──────────────────────────────────────────── */
async function lerVetor(nome, obterBytes) {
  const ext = nome.toLowerCase().split(".").pop();
  if (ext === "geojson" || ext === "json") {
    let gj = JSON.parse(new TextDecoder().decode(await obterBytes(nome)));
    if (gj && gj.type === "Feature") gj = { type: "FeatureCollection", features: [gj] };
    else if (gj && gj.type && gj.coordinates) gj = { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: gj }] };   // geometria solta
    return reprojetarSeNecessario(gj);
  }
  if (ext === "kml") return toGeoJSON.kml(new DOMParser().parseFromString(new TextDecoder().decode(await obterBytes(nome)), "text/xml"));
  if (ext === "kmz") { const z = await JSZip.loadAsync(await obterBytes(nome)); const k = Object.values(z.files).find((f) => /\.kml$/i.test(f.name)); if (!k) throw new Error("O KMZ não tem arquivo KML dentro"); return toGeoJSON.kml(new DOMParser().parseFromString(await k.async("string"), "text/xml")); }
  if (ext === "shp") {
    await carregar("shp");
    const baseN = nome.slice(0, -4);
    const shpB = await obterBytes(nome), dbfB = await obterBytes(baseN + ".dbf").catch(() => null), prj = await obterBytes(baseN + ".prj").then((b) => new TextDecoder().decode(b)).catch(() => undefined);
    return shp.combine([shp.parseShp(shpB, prj), dbfB ? shp.parseDbf(dbfB) : []]);
  }
  if (ext === "gpkg") throw new Error("GeoPackage ainda não é lido no navegador: no QGIS, exporte a camada como GeoJSON ou Shapefile");
  throw new Error(`formato .${ext} não suportado`);
}
const geomTipo = (gj) => { const t = gj.features?.find((f) => f.geometry)?.geometry.type || ""; return /Point/.test(t) ? "ponto" : /Line/.test(t) ? "linha" : "area"; };

function adicionarVetor(nome, gj, estilo, visivel = true) {
  const feats = (gj.features || []).filter((f) => f.geometry);
  if (!feats.length) throw new Error("camada sem geometrias");
  const c = { id: ++PROJ.seq, nome, tipo: "vetor", geom: geomTipo(gj), estilo, gj: { type: "FeatureCollection", features: feats }, cor: PALETA[(PROJ.seq - 1) % PALETA.length].replace(/^#(..)(..)(..)$/, (m, r, g, b) => `rgba(${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(b, 16)},1)`) };
  c.camada = new ol.layer.Vector({ source: new ol.source.Vector({ features: feats.map((f) => fmtGeo.readFeature(f)) }), style: estiloCamada(c), visible: visivel, declutter: true });
  PROJ.camadas.push(c); grupoProjeto.getLayers().push(c.camada);
  return c;
}
function adicionarTiles(nome, ds) {
  const q = new URLSearchParams(ds.replace(/&amp;/g, "&"));
  const url = q.get("url");
  if (!url) return null;
  let fonte;
  // a Esri não tem foto acima do nível 18 em boa parte do Brasil ("Map data not yet available"): o bloco é ampliado
  const zmax = Math.min(Number(q.get("zmax")) || 19, /World_Imagery/i.test(url) ? 18 : 19);
  if (q.get("type") === "xyz") fonte = new ol.source.XYZ({ url, crossOrigin: "anonymous", maxZoom: zmax });
  else if (q.get("layers")) fonte = new ol.source.TileWMS({ url, crossOrigin: "anonymous", params: { LAYERS: q.getAll("layers").join(","), STYLES: q.getAll("styles").join(","), FORMAT: q.get("format") || "image/png", TRANSPARENT: true } });
  else return null;
  const c = { id: ++PROJ.seq, nome, tipo: "tiles", camada: new ol.layer.Tile({ source: fonte, opacity: 1 }) };
  PROJ.camadas.push(c); grupoProjeto.getLayers().insertAt(0, c.camada);
  return c;
}

async function abrirArquivos(lista) {
  const arquivos = {};  // nome em minúsculas (só o nome) → função que devolve os bytes
  let projetoXML = null, nomeProjeto = "";
  const avisos = [];
  for (const f of lista) {
    const n = f.name.toLowerCase();
    if (n.endsWith(".zip")) {
      const z = await JSZip.loadAsync(f);
      for (const e of Object.values(z.files)) if (!e.dir) arquivos[e.name.split("/").pop().toLowerCase()] = () => e.async("arraybuffer");
    } else arquivos[n] = () => f.arrayBuffer();
  }
  const obter = async (nome) => { const g = arquivos[nome.split(/[\\/]/).pop().toLowerCase()]; if (!g) throw new Error(`arquivo ${nome} não enviado`); return g(); };
  const qgz = Object.keys(arquivos).find((n) => n.endsWith(".qgz")), qgs = Object.keys(arquivos).find((n) => n.endsWith(".qgs"));
  if (qgz) { const z = await JSZip.loadAsync(await arquivos[qgz]()); const x = Object.values(z.files).find((e) => /\.qgs$/i.test(e.name)); projetoXML = await x.async("string"); nomeProjeto = qgz; }
  else if (qgs) { projetoXML = new TextDecoder().decode(await arquivos[qgs]()); nomeProjeto = qgs; }
  const novas = [];
  if (projetoXML) {
    const doc = new DOMParser().parseFromString(projetoXML, "text/xml");
    const arvore = [...doc.querySelectorAll("layer-tree-layer")].map((t) => ({ id: t.getAttribute("id"), ligada: t.getAttribute("checked") === "Qt::Checked" }));
    const porId = Object.fromEntries([...doc.querySelectorAll("projectlayers > maplayer")].map((ml) => [ml.querySelector(":scope > id")?.textContent, ml]));
    const ordem = arvore.length ? arvore : Object.keys(porId).map((id) => ({ id, ligada: true }));
    for (const { id, ligada } of [...ordem].reverse()) {  // de baixo para cima, como no QGIS
      const ml = porId[id]; if (!ml) continue;
      const nome = ml.querySelector(":scope > layername")?.textContent || "camada";
      const ds = ml.querySelector(":scope > datasource")?.textContent || "", prov = ml.querySelector(":scope > provider")?.textContent || "";
      try {
        if (ml.getAttribute("type") === "raster") {
          if (prov === "wms") { const c = adicionarTiles(nome, ds); if (c) { c.camada.setVisible(ligada); novas.push(c); continue; } }
          avisos.push(`${nome}: imagem raster local (GeoTIFF) não é aberta no navegador`); continue;
        }
        if (prov !== "ogr") { avisos.push(`${nome}: fonte "${prov}" não suportada (exporte como GeoJSON/Shapefile)`); continue; }
        const arq = ds.split("|")[0];
        const gj = await lerVetor(arq, obter);
        novas.push(adicionarVetor(nome, gj, lerEstilo(ml), ligada));
      } catch (e) { avisos.push(`${nome}: ${e.message}`); }
    }
  } else {
    for (const n of Object.keys(arquivos).filter((n) => /\.(geojson|json|kml|kmz|shp|gpkg)$/.test(n))) {
      try { novas.push(adicionarVetor(n.replace(/\.[^.]+$/, ""), await lerVetor(n, obter), null)); } catch (e) { avisos.push(`${n}: ${e.message}`); }
    }
  }
  return { novas, avisos, nomeProjeto };
}

// cor vinda de arquivo do QGIS: só aceita #hex ou rgb()/rgba() (evita injetar texto no atributo style)
const corSeg = (v) => /^#?[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i.test(String(v || "")) ? v : "#888";

/* ── painel ────────────────────────────────────────────────────────── */
function listarProjeto() {
  const ul = $("projLista");
  ul.innerHTML = PROJ.camadas.slice().reverse().map((c) => `<li><label class="check"><input type="checkbox" data-pv="${c.id}"${c.camada.getVisible() ? " checked" : ""}>
    <span class="sw" style="background:${c.tipo === "tiles" ? "linear-gradient(135deg,#6b8,#357)" : corSeg(c.estilo?.unico?.fill || c.estilo?.classes?.[0]?.fill || c.cor)}"></span>${esc(c.nome)}</label>
    <span class="acoes-proj">${c.tipo === "vetor" ? `<button type="button" data-pz="${c.id}" title="Enquadrar">⌖</button>` : ""}<button type="button" data-px="${c.id}" title="Tirar do mapa">×</button></span></li>`).join("");
  ul.hidden = !PROJ.camadas.length;
  if (typeof atualizarLegendaMapa === "function") atualizarLegendaMapa();
  document.querySelectorAll("[data-pv]").forEach((i) => i.addEventListener("change", () => { PROJ.camadas.find((c) => c.id === +i.dataset.pv).camada.setVisible(i.checked); if (typeof atualizarLegendaMapa === "function") atualizarLegendaMapa(); }));
  document.querySelectorAll("[data-pz]").forEach((b) => b.addEventListener("click", () => { const c = PROJ.camadas.find((x) => x.id === +b.dataset.pz); mapa.getView().fit(c.camada.getSource().getExtent(), { padding: [40, 40, 40, 40], maxZoom: 18 }); }));
  document.querySelectorAll("[data-px]").forEach((b) => b.addEventListener("click", () => { const c = PROJ.camadas.find((x) => x.id === +b.dataset.px); grupoProjeto.getLayers().remove(c.camada); PROJ.camadas = PROJ.camadas.filter((x) => x !== c); listarProjeto(); }));
}
$("projArq").addEventListener("change", async (e) => {
  const fs = [...e.target.files]; if (!fs.length) return;
  const msg = $("projMsg"); msg.textContent = "Lendo…"; msg.classList.remove("erro");
  try {
    const { novas, avisos, nomeProjeto } = await abrirArquivos(fs);
    const ext = ol.extent.createEmpty();
    novas.filter((c) => c.tipo === "vetor").forEach((c) => ol.extent.extend(ext, c.camada.getSource().getExtent()));
    if (!ol.extent.isEmpty(ext)) mapa.getView().fit(ext, { padding: [40, 40, 40, 40], maxZoom: 18 });
    msg.textContent = `${nomeProjeto ? `Projeto ${nomeProjeto}: ` : ""}${novas.length} camada(s) aberta(s).${avisos.length ? ` Não abertas: ${avisos.join("; ")}.` : ""}`;
    if (!novas.length) msg.classList.add("erro");
    listarProjeto();
  } catch (err) { msg.textContent = `Não foi possível abrir: ${err.message}`; msg.classList.add("erro"); }
  e.target.value = "";
});

// legenda do mapa e pacote do QGIS
function itensProjeto() {
  const it = [];
  for (const c of PROJ.camadas.filter((x) => x.tipo === "vetor" && x.camada.getVisible()).reverse()) {
    const tipo = c.geom === "ponto" ? "bola" : c.geom;
    if (c.estilo?.classes?.length) { it.push({ tipo: "titulo", rotulo: c.nome }); c.estilo.classes.slice(0, 12).forEach((k) => it.push({ tipo, fill: k.fill, stroke: k.stroke || k.fill, rotulo: k.rotulo || "—" })); }
    else { const cor = coresDe(c, {}); it.push({ tipo, fill: cor.fill || cor.stroke, stroke: cor.stroke, rotulo: c.nome }); }
  }
  return it;
}
function arquivosProjetoQGIS(zip) {
  const hexDe = (c) => { const m = String(c || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); return m ? "#" + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, "0")).join("") : "#e6194b"; };
  return PROJ.camadas.filter((c) => c.tipo === "vetor" && c.camada.getVisible()).map((c, i) => {
    const feats = c.gj.features.map((f) => { const cor = coresDe(c, f.properties || {}); return { ...f, properties: { ...(f.properties || {}), rotulo: cor.rotulo, cor: hexDe(c.geom === "linha" ? cor.stroke : cor.fill || cor.stroke) } }; });
    const arq = `camadas/projeto_${i + 1}.geojson`;
    zip.file(arq, JSON.stringify({ type: "FeatureCollection", features: feats }));
    return { arq, nome: c.nome, geom: c.geom, rotulo_campo: c.estilo?.rotuloCampo || null };
  });
}
