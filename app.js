/* GeoMapa QGIS – gera mapas de localização / áreas de influência no navegador
   e um pacote (camadas + script PyQGIS) para refinar o mapa no QGIS. */
"use strict";

const IBGE = "https://servicodados.ibge.gov.br/api";
const BASES = {
  osm: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", max: 19,
         credito: "© colaboradores do OpenStreetMap",
         attr: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
  satelite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", max: 19,
              credito: "Esri World Imagery (Esri, Maxar, Earthstar Geographics)",
              attr: "Imagem © Esri, Maxar, Earthstar Geographics" },
  claro: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", max: 16,
           credito: "Esri World Light Gray Base (Esri, HERE, Garmin, © OpenStreetMap)",
           attr: "Base © Esri, HERE, Garmin, © OpenStreetMap" },
  topo: { url: "https://tile.opentopomap.org/{z}/{x}/{y}.png", max: 17,
          credito: "© OpenTopoMap (CC-BY-SA), © OpenStreetMap",
          attr: '© <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA), © OpenStreetMap' },
  esri_ruas: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", max: 19,
               credito: "Esri World Street Map (Esri, HERE, Garmin, © OpenStreetMap)", attr: "© Esri, HERE, Garmin, © OpenStreetMap" },
  esri_topo: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", max: 19,
               credito: "Esri World Topographic Map (Esri, HERE, Garmin, USGS, © OpenStreetMap)", attr: "© Esri, HERE, Garmin, USGS, © OpenStreetMap" },
  carto: { url: "https://{a-d}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png", max: 19,
           credito: "© CARTO, © colaboradores do OpenStreetMap", attr: "© CARTO, © OpenStreetMap" },
  carto_escuro: { url: "https://{a-d}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png", max: 19,
                  credito: "© CARTO, © colaboradores do OpenStreetMap", attr: "© CARTO, © OpenStreetMap" },
};
// fundos com data: Esri Wayback (versões 2014→hoje), Sentinel-2 sem nuvens por ano (EOX) e NASA MODIS por dia
const RELEASES_WB = { lista: null, carregando: null };
async function versoesWayback() {
  if (RELEASES_WB.lista) return RELEASES_WB.lista;
  RELEASES_WB.carregando ||= fetch("https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json").then((r) => r.json()).then((cfg) => {
    RELEASES_WB.lista = Object.entries(cfg).map(([id, v]) => ({ id: Number(id), data: (v.itemTitle.match(/\d{4}-\d{2}-\d{2}/) || [""])[0], meta: v.metadataLayerUrl }))
      .filter((v) => v.data).sort((a, b) => b.data.localeCompare(a.data));
    return RELEASES_WB.lista;
  });
  return RELEASES_WB.carregando;
}
const urlWayback = (id) => `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${id}/{z}/{y}/{x}`;
const ANOS_S2 = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2016];
const urlS2 = (ano) => `https://tiles.maps.eox.at/wmts/1.0.0/${ano === 2016 ? "s2cloudless" : `s2cloudless-${ano}`}_3857/default/g/{z}/{y}/{x}.jpg`;
const urlNasa = (dia) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${dia}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
const fmtDataBR = (s) => (s ? s.split("-").reverse().join("/") : "");
// descreve um fundo (chave + versão/ano/dia escolhidos) num formato só: url, zoom máximo e crédito
// GOES-19: imagem de 10 em 10 min; a NASA publica com 30 a 90 min de atraso (ferramentas.js acha a mais nova)
let goesOffset = 60;
function horaGoes() {
  const d = new Date(Date.now() - goesOffset * 60000);
  d.setUTCSeconds(0, 0); d.setUTCMinutes(Math.floor(d.getUTCMinutes() / 10) * 10);
  return d.toISOString().replace(".000Z", "Z");
}
const fmtHoraGoes = (h) => new Date(h).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
function fundo(k, versao) {
  if (k === "wayback") {
    const v = versao || $("wbVersao")?.value, d = RELEASES_WB.lista?.find((x) => String(x.id) === String(v));
    return { url: urlWayback(v), max: (d?.data || "2020") < "2018" ? 17 : 18, nome: `Satélite Esri – versão de ${fmtDataBR(d?.data)}`, rotulo: `Esri ${fmtDataBR(d?.data)}`,
      credito: `Esri World Imagery Wayback, versão de ${fmtDataBR(d?.data)}${fotoInfo[v] ? ` (foto ${fotoInfo[v]})` : ""} (Esri, Maxar, Earthstar Geographics)`, attr: "Imagem © Esri, Maxar, Earthstar Geographics (Wayback)" };
  }
  if (k === "sentinel") {
    const ano = Number(versao || $("s2Ano")?.value || 2024);
    return { url: urlS2(ano), max: 14, nome: `Sentinel-2 sem nuvens ${ano}`, rotulo: `Sentinel-2 ${ano}`,
      credito: `Sentinel-2 cloudless ${ano} – s2maps.eu, EOX IT Services GmbH (contém dados Copernicus Sentinel modificados ${ano}; licença ${ano === 2016 ? "CC BY 4.0" : "CC BY-NC-SA 4.0, uso não comercial"})`,
      attr: `Sentinel-2 cloudless ${ano} – s2maps.eu by EOX (Copernicus Sentinel ${ano})` };
  }
  if (k === "goes") {
    const h = horaGoes();
    return { url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-East_ABI_GeoColor/default/${h}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`, max: 7,
      nome: `GOES-19 tempo real – ${fmtHoraGoes(h)}`, rotulo: `GOES ${fmtHoraGoes(h)}`,
      credito: `NASA EOSDIS GIBS – GOES-19 (GOES-East) ABI GeoColor de ${fmtHoraGoes(h)} (atualiza a cada 10 min, ~2 km)`, attr: "Imagem NASA EOSDIS GIBS / NOAA (GOES-19 GeoColor)" };
  }
  if (k === "viirs") {
    const dia = versao || $("nasaData")?.value;
    return { url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${dia}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, max: 9,
      nome: `NOAA-20 VIIRS ${fmtDataBR(dia)}`, rotulo: `VIIRS ${fmtDataBR(dia)}`,
      credito: `NASA EOSDIS GIBS – NOAA-20 VIIRS cor verdadeira de ${fmtDataBR(dia)} (~375 m)`, attr: "Imagem NASA EOSDIS GIBS (NOAA-20 VIIRS)" };
  }
  if (k === "nasa") {
    const dia = versao || $("nasaData")?.value;
    return { url: urlNasa(dia), max: 9, nome: `NASA MODIS ${fmtDataBR(dia)}`, rotulo: `NASA ${fmtDataBR(dia)}`,
      credito: `NASA EOSDIS GIBS – MODIS Terra cor verdadeira de ${fmtDataBR(dia)} (escala regional, ~250 m)`, attr: "Imagem NASA EOSDIS GIBS (MODIS Terra)" };
  }
  const b = BASES[k] || BASES.osm;
  return { ...b, max: ZOOM_FONTE[k] || b.max, nome: $("base").querySelector(`option[value="${k}"]`)?.textContent || k, rotulo: "Imagem atual" };
}
const creditoFundo = () => fundo($("base").value).credito + (camadaComp.getVisible() ? `; comparação (à direita da linha): ${fundoComp().credito}` : "") + (camadaRotulos.getVisible() ? "; rótulos © Esri" : "");
const fotoInfo = {};  // versão Wayback → "Maxar de 05/12/2016, 31 cm"
const COR = { verde: "#3e5a1e", ouro: "#795c01", texto: "#333333" };

// personalização do mapa (salva no navegador)
const PERS_PADRAO = { cabecalho: "#1f4d3a", faixa: "#c49a2c", ponto: "#e31a1c", simbolo: "circulo", tamPonto: 7,
  ada: "#ff8c00", aid: "#9b78c8", aii: "#e6e678", grade: true, norte: true, escala: true, situacao: true, vertices: false, referencias: true, logo: "" };
const pers = { ...PERS_PADRAO };
try { Object.assign(pers, JSON.parse(localStorage.getItem("geomapa_pers") || "{}")); } catch (e) { /* sem armazenamento */ }
function rgbaHex(h, a) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function escurecer(h, f = 0.55) {
  const n = parseInt(h.slice(1), 16);
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f).toString(16).padStart(2, "0")).join("");
}
function simboloPonto(raio) {
  const fill = new ol.style.Fill({ color: pers.ponto }), stroke = new ol.style.Stroke({ color: "#fff", width: 2 * K });
  if (pers.simbolo === "quadrado") return new ol.style.RegularShape({ points: 4, radius: raio * 1.25, angle: Math.PI / 4, fill, stroke });
  if (pers.simbolo === "estrela") return new ol.style.RegularShape({ points: 5, radius: raio * 1.5, radius2: raio * 0.65, fill, stroke });
  if (pers.simbolo === "triangulo") return new ol.style.RegularShape({ points: 3, radius: raio * 1.35, fill, stroke });
  return new ol.style.Circle({ radius: raio, fill, stroke });
}
function pontoCanvas(ctx, cx, cy, r, borda) {
  ctx.fillStyle = pers.ponto; ctx.strokeStyle = "#fff"; ctx.lineWidth = borda;
  ctx.beginPath();
  const n = { quadrado: 4, triangulo: 3, estrela: 10 }[pers.simbolo] || 0;
  if (!n) ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  else for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + (pers.simbolo === "quadrado" ? Math.PI / 4 : 0) + (i * 2 * Math.PI) / n;
    const rr = pers.simbolo === "estrela" ? (i % 2 ? r * 0.65 : r * 1.5) : pers.simbolo === "quadrado" ? r * 1.25 : r * 1.35;
    ctx.lineTo(cx + rr * Math.cos(ang), cy + rr * Math.sin(ang));
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function estiloADA(f) {
  const base = estilo(rgbaHex(pers.ada, 0.6), escurecer(pers.ada), 2)();
  if (!pers.vertices || mapa.getView().getResolution() / K > 6) return base;  // vértices só em escala de detalhe
  const g = f.getGeometry(), polis = g.getType() === "Polygon" ? [g.getCoordinates()] : g.getCoordinates();
  const out = [base];
  let i = 0;
  for (const poli of polis) for (const c of poli[0].slice(0, -1)) {
    i++;
    out.push(new ol.style.Style({ geometry: new ol.geom.Point(c),
      image: new ol.style.Circle({ radius: 2.6 * K, fill: new ol.style.Fill({ color: "#fff" }), stroke: new ol.style.Stroke({ color: escurecer(pers.ada), width: 1.4 * K }) }),
      text: new ol.style.Text({ text: `V${i}`, offsetY: -10 * K, font: `bold ${Math.round(10 * K)}px Arial`,
        fill: new ol.style.Fill({ color: escurecer(pers.ada, 0.45) }), stroke: new ol.style.Stroke({ color: "#fff", width: 3 * K }) }) }));
  }
  return out;
}

const $ = (id) => document.getElementById(id);
const fmtGeo = new ol.format.GeoJSON({ featureProjection: "EPSG:3857", dataProjection: "EPSG:4326" });

const estado = {
  ponto: null,      // [lon, lat]
  lote: null,       // GeoJSON Feature (Polygon/MultiPolygon)
  municipio: null,  // { feature, nome, uf }
  ufs: null,        // FeatureCollection das UFs (malha mínima)
  travado: false,   // ponto travado: cliques, buscas e coordenadas não o movem
};

/* ── mapa ─────────────────────────────────────────────────────────────── */

// Fator de escala dos símbolos: 1 na tela; maior ao exportar em 200 dpi, para manter o tamanho impresso.
let K = 1;
let exportando = false;

function estilo(fill, stroke, width) {
  return () => new ol.style.Style({
    fill: new ol.style.Fill({ color: fill }),
    stroke: new ol.style.Stroke({ color: stroke, width: width * K }),
  });
}

const fonteBase = new ol.source.XYZ({ crossOrigin: "anonymous" });
const camadaBase = new ol.layer.Tile({ source: fonteBase });
const camadaRotulos = new ol.layer.Group({ visible: false, layers: [
  new ol.layer.Tile({ className: "ol-layer rotulos", source: new ol.source.XYZ({ crossOrigin: "anonymous", maxZoom: 19, url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}" }) }),
  new ol.layer.Tile({ className: "ol-layer rotulos", source: new ol.source.XYZ({ crossOrigin: "anonymous", maxZoom: 19, attributions: "Rótulos © Esri", url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}" }) }),
] });
const camadaComp = new ol.layer.Tile({ className: "comparar", visible: false });
const camadas = {
  municipio: new ol.layer.Vector({ source: new ol.source.Vector(), style: estilo("rgba(0,0,0,0)", "#111", 2.2) }),
  aii: new ol.layer.Vector({ source: new ol.source.Vector(), style: () => estilo(rgbaHex(pers.aii, 0.28), escurecer(pers.aii), 1.6)() }),
  aid: new ol.layer.Vector({ source: new ol.source.Vector(), style: () => estilo(rgbaHex(pers.aid, 0.3), escurecer(pers.aid), 1.6)() }),
  lote: new ol.layer.Vector({ source: new ol.source.Vector(), style: estiloADA }),
  ponto: new ol.layer.Vector({
    source: new ol.source.Vector(),
    style: (f) => new ol.style.Style({
      image: simboloPonto(pers.tamPonto * K),
      text: new ol.style.Text({
        text: $("rotulo").value.trim(), offsetY: -(pers.tamPonto * 1.4 + 7) * K, font: `bold ${Math.round(13 * K)}px Arial`,
        fill: new ol.style.Fill({ color: "#b00000" }), stroke: new ol.style.Stroke({ color: "#fff", width: 3 * K }),
      }),
    }),
  }),
};

const mapa = new ol.Map({
  target: "mapa",
  layers: [camadaBase, camadaComp, camadaRotulos, grupoTema, camadas.municipio, camadas.aii, camadas.aid, camadas.lote, camadas.ponto],
  view: new ol.View({ center: ol.proj.fromLonLat([-47.9, -15.8]), zoom: 4, maxZoom: 19 }),
  controls: ol.control.defaults.defaults({ attributionOptions: { collapsible: false } })
    .extend([new ol.control.ScaleLine({ units: "metric" })]),
});

// Nível máximo em que cada fundo tem blocos de verdade. Acima disso o bloco é ampliado (a Esri devolve
// "Map data not yet available" no satélite acima do nível 18 em boa parte do Brasil).
const ZOOM_FONTE = { osm: 19, satelite: 18, claro: 16, topo: 17, esri_ruas: 19, esri_topo: 19 };
const SATELITES = ["satelite", "wayback", "sentinel", "nasa", "goes", "viirs"];
const fundoComp = () => fundo($("base").value === "sentinel" ? "sentinel" : "wayback", $("cmpVersao")?.value);
async function aplicarBase() {
  const k = $("base").value;
  $("wbBloco").hidden = k !== "wayback"; $("s2Bloco").hidden = k !== "sentinel"; $("nasaBloco").hidden = k !== "nasa" && k !== "viirs";
  $("goesBloco").hidden = k !== "goes";
  $("satBloco").hidden = !SATELITES.includes(k);
  if (k === "wayback" || $("comparar").checked) await preencherVersoes();
  const b = fundo(k);
  camadaBase.setSource(new ol.source.XYZ({ url: b.url, attributions: b.attr, crossOrigin: "anonymous", maxZoom: b.max }));
  mapa.getView().setMaxZoom(19);
  camadaRotulos.setVisible(SATELITES.includes(k) && $("rotulos").checked);
  const comp = $("comparar").checked && (k === "wayback" || k === "sentinel" || k === "satelite");
  camadaComp.setVisible(comp); $("cmpBloco").hidden = !comp;
  if (comp) { const c = fundoComp(); camadaComp.setSource(new ol.source.XYZ({ url: c.url, attributions: c.attr, crossOrigin: "anonymous", maxZoom: c.max })); }
  atualizarFotoInfo();
}
async function preencherVersoes() {
  let lista;
  try { lista = await versoesWayback(); } catch (e) { $("wbInfo").textContent = "O histórico da Esri não respondeu agora."; return; }
  const todas = $("wbTodas").checked;
  const porAno = todas ? lista : lista.filter((v, i) => i === 0 || v.data.slice(0, 4) !== lista[i - 1].data.slice(0, 4));
  for (const [id, sel] of [["wbVersao", $("wbVersao").value], ["cmpVersao", $("cmpVersao").value]]) {
    const el = $(id);
    if (id === "cmpVersao" && $("base").value === "sentinel") {
      el.innerHTML = ANOS_S2.map((a) => `<option value="${a}">Sentinel-2 ${a}</option>`).join("");
      el.value = ANOS_S2.includes(Number(sel)) ? sel : String(ANOS_S2[ANOS_S2.length - 1]);
      continue;
    }
    el.innerHTML = porAno.map((v) => `<option value="${v.id}">${todas ? fmtDataBR(v.data) : `${v.data.slice(0, 4)} (versão de ${fmtDataBR(v.data)})`}</option>`).join("");
    if (sel && [...el.options].some((o) => o.value === sel)) el.value = sel;
    else el.value = String(id === "cmpVersao" ? porAno[porAno.length - 1].id : porAno[0].id);
  }
}
// data da foto que a Esri usou no ponto (metadados de cada versão do Wayback)
let fotoSeq = 0;
async function atualizarFotoInfo() {
  const k = $("base").value, seq = ++fotoSeq;
  const alvo = estado.ponto || ol.proj.toLonLat(mapa.getView().getCenter());
  const versoes = [k === "wayback" && $("wbVersao").value, camadaComp.getVisible() && $("base").value !== "sentinel" && $("cmpVersao").value].filter(Boolean);
  if (!versoes.length) { $("wbInfo").textContent = ""; return; }
  if (versoes.some((v) => !fotoInfo[v])) $("wbInfo").textContent = "Consultando a data da foto…";
  const lista = await versoesWayback().catch(() => []);
  const partes = [];
  for (const v of versoes) {
    const r = lista.find((x) => String(x.id) === String(v));
    if (!r) continue;
    if (!fotoInfo[v]) {
      const achados = await Promise.all([3, 4, 5, 6, 7, 8, 9].map((L) => fetch(`${r.meta}/${L}/query?` + new URLSearchParams({ geometry: `${alvo[0]},${alvo[1]}`, geometryType: "esriGeometryPoint", inSR: "4326",
        spatialRel: "esriSpatialRelIntersects", outFields: "SRC_DATE2,NICE_DESC,SRC_RES", returnGeometry: "false", f: "json" })).then((x) => x.json()).then((d) => d.features?.[0]?.attributes).catch(() => null)));
      const a = achados.find(Boolean);
      if (a) fotoInfo[v] = `${a.NICE_DESC || "satélite"} de ${new Date(a.SRC_DATE2).toLocaleDateString("pt-BR", { timeZone: "UTC" })}, ${a.SRC_RES < 1 ? `${Math.round(a.SRC_RES * 100)} cm` : `${a.SRC_RES} m`} por pixel`;
    }
    partes.push(`versão ${fmtDataBR(r.data)}: ${fotoInfo[v] ? `foto ${fotoInfo[v]}` : "data da foto não informada"}`);
  }
  if (seq === fotoSeq) $("wbInfo").textContent = partes.length ? `No ${estado.ponto ? "ponto" : "centro do mapa"} – ${partes.join(" · ")}.` : "";
}
// cortina de comparação: a camada "depois" aparece só à direita da linha
function linhaComp(ev) {
  const W = mapa.getSize()[0] * (Number($("cmpPos").value) / 100), Hh = mapa.getSize()[1];
  return [ol.render.getRenderPixel(ev, [W, 0]), ol.render.getRenderPixel(ev, [W, Hh]), ol.render.getRenderPixel(ev, [mapa.getSize()[0], Hh]), ol.render.getRenderPixel(ev, [mapa.getSize()[0], 0])];
}
camadaComp.on("prerender", (ev) => { const [tl, bl, br, tr] = linhaComp(ev), c = ev.context; c.save(); c.beginPath(); c.moveTo(tl[0], tl[1]); c.lineTo(bl[0], bl[1]); c.lineTo(br[0], br[1]); c.lineTo(tr[0], tr[1]); c.closePath(); c.clip(); });
camadaComp.on("postrender", (ev) => {
  const c = ev.context; c.restore();
  const [tl, bl] = linhaComp(ev), px = ol.render.getRenderPixel(ev, [1, 1])[0] - ol.render.getRenderPixel(ev, [0, 0])[0];
  c.save(); c.strokeStyle = "#fff"; c.lineWidth = 3 * px; c.beginPath(); c.moveTo(tl[0], tl[1]); c.lineTo(bl[0], bl[1]); c.stroke();
  c.font = `bold ${Math.round(12 * px * K)}px Arial`; c.textBaseline = "top";
  const rot = (t, x, dir) => { const w = c.measureText(t).width + 12 * px; const x0 = dir < 0 ? x - w - 6 * px : x + 6 * px;
    c.fillStyle = "rgba(0,0,0,.62)"; c.fillRect(x0, tl[1] + 8 * px, w, 20 * px * K); c.fillStyle = "#fff"; c.fillText(t, x0 + 6 * px, tl[1] + 12 * px); };
  rot(fundo($("base").value).rotulo, tl[0], -1); rot(fundoComp().rotulo, tl[0], 1);
  c.restore();
});

/* ── geometria derivada ───────────────────────────────────────────────── */

const modelo = () => document.querySelector("input[name=modelo]:checked").value;
const raios = () => {
  const r1 = Math.max(1, Number($("raio1").value) || 100);
  const r2 = Math.max(r1 + 1, Number($("raio2").value) || 200);
  return [r1, r2];
};

function geometrias() {
  if (!estado.ponto) return {};
  const [r1, r2] = raios();
  const centro = turf.point(estado.ponto);
  // AID e AII: círculos em volta do ponto (mesmo com a ADA desenhada)
  const c1 = turf.circle(centro, r1 / 1000, { steps: 128, units: "kilometers" });
  const c2 = turf.circle(centro, r2 / 1000, { steps: 128, units: "kilometers" });
  const anel = turf.difference(turf.featureCollection([c2, c1]));
  return { ponto: centro, aid: c1, aii: anel };
}

function desenhar(enquadrar) {
  for (const c of Object.values(camadas)) c.getSource().clear();
  const g = geometrias();
  const m = modelo();
  if (g.ponto) camadas.ponto.getSource().addFeature(fmtGeo.readFeature(g.ponto));
  if (estado.lote) camadas.lote.getSource().addFeature(fmtGeo.readFeature(estado.lote));
  if (m === "influencia" && g.aid) {
    camadas.aid.getSource().addFeature(fmtGeo.readFeature(g.aid));
    camadas.aii.getSource().addFeature(fmtGeo.readFeature(g.aii));
  }
  const mostrarMun = m === "municipio" || $("mostrar-mun").checked;
  if (mostrarMun && estado.municipio) camadas.municipio.getSource().addFeature(fmtGeo.readFeature(estado.municipio.feature));
  $("raios").style.display = m === "influencia" ? "" : "none";
  const ok = !!estado.ponto;
  for (const id of ["btn-png", "btn-pdf", "btn-qgis"]) $(id).disabled = !ok;
  if (ok && $("status").dataset.inicial !== "0") { status(""); $("status").dataset.inicial = "0"; }
  if (enquadrar && ok) enquadrarMapa();
  if (typeof infoADA === "function") { infoADA(); mostrarTrava(); if (estado.travado) salvarTrava(); atualizarLegendaMapa(); }
}

function nomesAreas() {
  const [r1, r2] = raios();
  return {
    ada: estado.lote ? `ADA – área do empreendimento (${textoArea(estado.lote)})` : "ADA – área do empreendimento",
    aid: `Área de influência direta (AID) – raio de ${r1} m (ilustrativo)`,
    aii: `Área de influência indireta (AII) – faixa de ${r1} a ${r2} m (ilustrativo)`,
  };
}

function enquadrarMapa() {
  const m = modelo();
  let ext = extensaoTema(m);
  if (ext) { /* enquadramento do tema */ }
  else if (m === "municipio" && estado.municipio) ext = camadas.municipio.getSource().getExtent();
  else if (m === "influencia") ext = camadas.aii.getSource().getExtent();
  else {
    const raio = estado.lote ? Math.max(250, turf.length(turf.polygonToLine(estado.lote), { units: "meters" })) : 450;
    ext = ol.extent.buffer(ol.extent.boundingExtent([ol.proj.fromLonLat(estado.ponto)]), raio * 1.4);
  }
  if (!ext || !isFinite(ext[0])) return;
  mapa.getView().cancelAnimations();
  mapa.getView().fit(ext, { padding: [40, 40, 40, 40], maxZoom: 19 });
}

/* ── localização ──────────────────────────────────────────────────────── */

function status(txt, erro) {
  $("status").textContent = txt;
  $("status").classList.toggle("erro", !!erro);
}

let seqPonto = 0;   // só a resposta do último clique vale (cliques rápidos não trocam o município)
async function definirPonto(lon, lat, origem) {
  if (estado.travado && !["arquivo", "ada", "restaurar"].includes(origem)) { avisoTrava(); return; }
  if (!isFinite(lon) || !isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    $("info-local").textContent = "Coordenadas inválidas.";
    $("info-local").classList.add("erro");
    return;
  }
  estado.ponto = [Number(lon.toFixed(6)), Number(lat.toFixed(6))];
  $("lat").value = estado.ponto[1];
  $("lon").value = estado.ponto[0];
  $("info-local").classList.remove("erro");
  $("info-local").textContent = "Procurando o município…";
  estado.municipio = null;
  desenhar(origem !== "clique");
  const seq = ++seqPonto;
  try {
    const m = await acharMunicipio(estado.ponto);
    if (seq !== seqPonto) return;
    estado.municipio = m;
    $("info-local").textContent = estado.municipio
      ? `Município: ${estado.municipio.nome}/${estado.municipio.uf}`
      : "Fora do território brasileiro: o limite municipal não estará disponível.";
  } catch (e) {
    if (seq !== seqPonto) return;
    $("info-local").textContent = "Não foi possível consultar o IBGE agora; o mapa funciona sem o limite municipal.";
  }
  desenhar(origem !== "clique" && (modelo() === "municipio" || !!TEMAS[modelo()]));
  if (temaEstado.id) agendarTema();
}

const cache = { mun: {}, nomes: {} };

async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

async function malhaUFs() {
  if (!estado.ufs) estado.ufs = await json(`${IBGE}/v3/malhas/paises/BR?formato=application/vnd.geo%2Bjson&intrarregiao=UF&qualidade=minima`);
  return estado.ufs;
}

async function acharMunicipio([lon, lat]) {
  const pt = turf.point([lon, lat]);
  const ufs = await malhaUFs();
  const uf = ufs.features.find((f) => turf.booleanPointInPolygon(pt, f));
  if (!uf) return null;
  const cod = uf.properties.codarea;
  if (!cache.mun[cod]) {
    // grava no cache só quando a malha E os nomes chegaram (senão o município aparecia como código até recarregar)
    const [malha, nomes] = await Promise.all([
      json(`${IBGE}/v3/malhas/estados/${cod}?formato=application/vnd.geo%2Bjson&intrarregiao=municipio&qualidade=intermediaria`),
      json(`${IBGE}/v1/localidades/estados/${cod}/municipios`)]);
    for (const m of nomes) cache.nomes[String(m.id)] = { nome: m.nome, uf: m.microrregiao?.mesorregiao?.UF?.sigla || "" };
    cache.mun[cod] = malha;
  }
  const f = cache.mun[cod].features.find((x) => turf.booleanPointInPolygon(pt, x));
  if (!f) return null;
  const n = cache.nomes[f.properties.codarea] || { nome: f.properties.codarea, uf: "" };
  return { feature: f, nome: n.nome, uf: n.uf };
}

async function buscarEndereco(q) {
  const ul = $("resultados");
  ul.hidden = false;
  ul.innerHTML = "<li><button disabled>Buscando…</button></li>";
  try {
    const r = await json(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=br&accept-language=pt-BR&q=${encodeURIComponent(q)}`);
    ul.innerHTML = "";
    if (!r.length) { ul.innerHTML = "<li><button disabled>Nada encontrado. Tente rua, número e cidade.</button></li>"; return; }
    for (const it of r) {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = it.display_name;
      b.onclick = () => {
        ul.hidden = true;
        if (!$("endereco").value) $("endereco").value = it.display_name.split(", ").slice(0, 4).join(", ");
        definirPonto(Number(it.lon), Number(it.lat), "busca");
      };
      li.appendChild(b);
      ul.appendChild(li);
    }
  } catch (e) {
    ul.innerHTML = "<li><button disabled>A busca de endereço não respondeu. Digite as coordenadas.</button></li>";
  }
}

async function lerArquivo(arq) {
  let texto, nome = arq.name.toLowerCase();
  if (nome.endsWith(".kmz")) {
    const zip = await JSZip.loadAsync(arq);
    const kml = Object.values(zip.files).find((f) => f.name.toLowerCase().endsWith(".kml"));
    if (!kml) throw new Error("KMZ sem arquivo KML dentro");
    texto = await kml.async("string");
    nome = "x.kml";
  } else texto = await arq.text();
  const gj = nome.endsWith(".kml")
    ? toGeoJSON.kml(new DOMParser().parseFromString(texto, "text/xml"))
    : JSON.parse(texto);
  const feats = (gj.type === "FeatureCollection" ? gj.features : [gj.type === "Feature" ? gj : turf.feature(gj)])
    .filter((f) => f && f.geometry);
  const poli = feats.find((f) => /Polygon/.test(f.geometry.type));
  const pt = feats.find((f) => f.geometry.type === "Point");
  if (!poli && !pt) throw new Error("O arquivo não tem ponto nem polígono");
  const c = pt ? pt.geometry.coordinates : turf.centroid(poli).geometry.coordinates;
  if (!c || !isFinite(c[0]) || !isFinite(c[1]) || Math.abs(c[1]) > 90 || Math.abs(c[0]) > 180) throw new Error("as coordenadas do arquivo são inválidas");
  estado.lote = poli ? turf.feature(poli.geometry, { nome: "Lote" }) : null;
  const desc = [poli ? "polígono do lote" : null, pt ? "ponto" : "ponto no centro do lote"].filter(Boolean).join(" e ");
  await definirPonto(c[0], c[1], "arquivo");
  $("info-local").textContent = `Arquivo carregado (${desc}). ` + $("info-local").textContent;
}

/* ── exportação do layout (A4 paisagem, 200 dpi) ──────────────────────── */

const DPI = 200, MM = DPI / 25.4;
const PAG = { w: Math.round(297 * MM), h: Math.round(210 * MM) };
// mm, igual ao script do QGIS; com o quadro de referências o mapa fica mais baixo
const QUADRO = { x: 13, y: 29, w: 188, get h() { return pers.referencias ? 148 : 168; } };

function renderizarMapa(larguraPx, alturaPx, soTema) {
  // Renderiza o mapa no tamanho do quadro do layout, mantendo o centro e a área visível na tela.
  return new Promise((resolve, reject) => {
    const view = mapa.getView();
    view.cancelAnimations();  // o enquadramento salvo não pode ser o de uma animação em curso
    const tamOrig = mapa.getSize();
    const resOrig = view.getResolution();
    const ext = view.calculateExtent(tamOrig);
    const res = Math.max(ol.extent.getWidth(ext) / larguraPx, ol.extent.getHeight(ext) / alturaPx);
    const div = mapa.getTargetElement();
    // relevo e imagens grandes podem demorar: após 120 s segue com o que já foi desenhado (alguns blocos podem faltar)
    let compor = null;
    const timeout = setTimeout(() => {
      if (compor) { console.warn("exportação: o fundo não terminou de carregar em 120 s; seguindo com o que já foi desenhado");
        status("Algumas partes do fundo não carregaram; o mapa pode sair com falhas. Tente de novo.", true); compor(); }
      else { restaurar(); reject(new Error("O fundo do mapa demorou demais para carregar.")); }
    }, 120000);
    exportando = true;  // o redimensionamento da exportação não deve recarregar o tema
    const ocultas = [];
    if (soTema) {
      for (const l of [camadaBase, camadaComp, camadaRotulos, ...Object.values(camadas), ...grupoTema.getLayers().getArray().filter((x) => x.getClassName() !== "tema")])
        if (l.getVisible()) { l.setVisible(false); ocultas.push(l); }
      // a transparência é aplicada no QGIS: a imagem do tema sai opaca
      grupoTema.getLayers().forEach((l) => { if (l.getClassName() === "tema") { l.set("opOrig", l.getOpacity()); l.setOpacity(1); } });
    }
    function restaurar() {
      setTimeout(() => { exportando = false; }, 800);
      ocultas.forEach((l) => l.setVisible(true));
      if (soTema) grupoTema.getLayers().forEach((l) => { if (l.get("opOrig") != null) { l.setOpacity(l.get("opOrig")); l.unset("opOrig"); } });
      div.style.width = ""; div.style.height = ""; div.style.flex = "";
      K = 1;
      Object.values(camadas).forEach((c) => c.changed());
      mapa.updateSize();
      view.setResolution(resOrig);
    }
    let feito = false;
    compor = () => {
      if (feito) return;
      feito = true;
      clearTimeout(timeout);
      try {
        const tela = document.createElement("canvas");
        tela.width = larguraPx; tela.height = alturaPx;
        const ctx = tela.getContext("2d");
        if (!soTema) { ctx.fillStyle = "#dde3d6"; ctx.fillRect(0, 0, larguraPx, alturaPx); }
        const proporcao = larguraPx / div.clientWidth;
        mapa.getViewport().querySelectorAll(".ol-layer canvas, canvas.ol-layer, .comparar canvas, .tema canvas, .tema-sombra canvas").forEach((cv) => {
          if (cv.width === 0) return;
          const op = cv.parentNode.style.opacity || cv.style.opacity;
          ctx.globalAlpha = soTema ? 1 : (op === "" ? 1 : Number(op));
          const m = (cv.style.transform || "").match(/^matrix\(([^(]*)\)$/);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          if (m) {
            const t = m[1].split(",").map(Number);
            ctx.setTransform(t[0] * proporcao, t[1], t[2], t[3] * proporcao, t[4] * proporcao, t[5] * proporcao);
          } else ctx.scale(proporcao, proporcao);
          ctx.drawImage(cv, 0, 0);
        });
        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        // georreferência do quadro exportado, fixada antes de o mapa voltar ao tamanho da tela
        const centro = view.getCenter();
        const eE = view.calculateExtent(mapa.getSize());
        const eW = eE[2] - eE[0], eH = eE[3] - eE[1];
        const geo = {
          extensao: eE,
          canto: (px, py) => ol.proj.toLonLat([eE[0] + (px / larguraPx) * eW, eE[3] - (py / alturaPx) * eH]),
          pixel: (lon, lat) => {
            const c = ol.proj.fromLonLat([lon, lat]);
            return [((c[0] - eE[0]) / eW) * larguraPx, ((eE[3] - c[1]) / eH) * alturaPx];
          },
          mPorPx: ol.proj.getPointResolution(view.getProjection(), eW / larguraPx, centro, "m"),
        };
        restaurar();
        resolve({ tela, geo });
      } catch (e) { restaurar(); reject(e); }
    };
    mapa.once("rendercomplete", compor);
    // Ajusta o elemento do mapa à proporção do quadro, com largura de tela razoável.
    const larguraCss = Math.min(1600, larguraPx / 1.0);
    const fator = larguraCss / larguraPx;
    div.style.flex = "none";  // o contêiner flexível não pode limitar a altura durante a exportação
    div.style.width = `${larguraCss}px`;
    div.style.height = `${alturaPx * fator}px`;
    K = (DPI / 96) * fator;
    Object.values(camadas).forEach((c) => c.changed());
    mapa.updateSize();
    view.setResolution(res / fator);
    mapa.renderSync();
  });
}

function dms(v, eixo) {
  const s = v < 0 ? (eixo === "lat" ? "S" : "O") : (eixo === "lat" ? "N" : "L");
  let a = Math.abs(v), g = Math.floor(a), m = Math.floor((a - g) * 60), sec = Math.round(((a - g) * 60 - m) * 60);
  if (sec === 60) { sec = 0; m += 1; }
  if (m === 60) { m = 0; g += 1; }
  return `${g}°${String(m).padStart(2, "0")}'${String(sec).padStart(2, "0")}" ${s}`;
}

function passoGrade(intervalo) {
  const op = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 18000, 36000].map((s) => s / 3600);
  return op.find((p) => intervalo / p <= 5) || 10;
}

function passoEscala(larguraM) {
  const alvo = larguraM / 16;
  for (let p = 0; p < 8; p++) for (const v of [1, 2, 2.5, 5]) if (v * 10 ** p >= alvo) return v * 10 ** p;
  return 1e7;
}

function quebrar(ctx, texto, largura) {
  const linhas = [];
  for (const par of String(texto).split("\n")) {
    let atual = "";
    for (const p of par.split(" ")) {
      const t = atual ? `${atual} ${p}` : p;
      if (ctx.measureText(t).width > largura && atual) { linhas.push(atual); atual = p; } else atual = t;
    }
    linhas.push(atual);
  }
  return linhas;
}

function caixa(ctx, x, y, w, h, fundo = "#fff", borda = "#888", larg = 0.25) {
  ctx.fillStyle = fundo;
  ctx.fillRect(x * MM, y * MM, w * MM, h * MM);
  ctx.strokeStyle = borda;
  ctx.lineWidth = larg * MM;
  ctx.strokeRect(x * MM, y * MM, w * MM, h * MM);
}

function fonte(ctx, pt, negrito) { ctx.font = `${negrito ? "bold " : ""}${pt * DPI / 72}px Arial, Helvetica, sans-serif`; }

async function montarLayout() {
  const Q = { x: QUADRO.x * MM, y: QUADRO.y * MM, w: Math.round(QUADRO.w * MM), h: Math.round(QUADRO.h * MM) };
  const { tela, geo } = await renderizarMapa(Q.w, Q.h);
  const cv = document.createElement("canvas");
  cv.width = PAG.w; cv.height = PAG.h;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, PAG.w, PAG.h);
  caixa(ctx, 4, 4, 289, 202, "#fff", "#333", 0.5);
  caixa(ctx, 4, 4, 289, 17, pers.cabecalho, pers.cabecalho, 0.1);
  caixa(ctx, 4, 21, 289, 1, pers.faixa, pers.faixa, 0.1);
  let largTit = 279;
  const logo = await imagemLogo();
  if (logo) {  // logotipo à direita do cabeçalho, sobre um fundo branco
    const hL = 13, wL = Math.min(50, (hL * logo.width) / logo.height);
    caixa(ctx, 289 - wL - 3, 6, wL + 2, hL + 2, "#fff", "#fff", 0.1);
    ctx.drawImage(logo, (289 - wL - 2) * MM, 7 * MM, wL * MM, hL * MM);
    largTit = 279 - wL - 6;
  }
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fonte(ctx, 15, true);
  ctx.fillText(($("titulo").value || "Mapa").toUpperCase(), 9 * MM, 9.6 * MM, largTit * MM);
  fonte(ctx, 8.5); ctx.fillStyle = "#f1ecd8";
  ctx.fillText($("subtitulo").value, 9 * MM, 16.8 * MM, largTit * MM);

  // mapa + moldura
  ctx.drawImage(tela, Q.x, Q.y);
  ctx.strokeStyle = "#222"; ctx.lineWidth = 0.4 * MM;
  ctx.strokeRect(Q.x, Q.y, Q.w, Q.h);

  // grade de coordenadas (marcas e rótulos nas bordas)
  const nw = geo.canto(0, 0), se = geo.canto(Q.w, Q.h);
  if (pers.grade) {
  const passo = passoGrade(Math.max(se[0] - nw[0], nw[1] - se[1]));
  fonte(ctx, 6.5); ctx.fillStyle = COR.texto; ctx.strokeStyle = "#333"; ctx.lineWidth = 0.25 * MM;
  for (let lon = Math.ceil(nw[0] / passo) * passo; lon < se[0]; lon += passo) {
    const x = Q.x + geo.pixel(lon, (nw[1] + se[1]) / 2)[0];
    ctx.beginPath(); ctx.moveTo(x, Q.y); ctx.lineTo(x, Q.y + 1.5 * MM); ctx.moveTo(x, Q.y + Q.h); ctx.lineTo(x, Q.y + Q.h - 1.5 * MM); ctx.stroke();
    ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(dms(lon, "lon"), x, Q.y - 0.8 * MM);
    ctx.textBaseline = "top"; ctx.fillText(dms(lon, "lon"), x, Q.y + Q.h + 0.8 * MM);
  }
  for (let lat = Math.ceil(se[1] / passo) * passo; lat < nw[1]; lat += passo) {
    const y = Q.y + geo.pixel((nw[0] + se[0]) / 2, lat)[1];
    ctx.beginPath(); ctx.moveTo(Q.x, y); ctx.lineTo(Q.x + 1.5 * MM, y); ctx.moveTo(Q.x + Q.w, y); ctx.lineTo(Q.x + Q.w - 1.5 * MM, y); ctx.stroke();
    for (const [xx, ang] of [[Q.x - 1 * MM, -Math.PI / 2], [Q.x + Q.w + 1 * MM, Math.PI / 2]]) {
      ctx.save(); ctx.translate(xx, y); ctx.rotate(ang); ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText(dms(lat, "lat"), 0, 0); ctx.restore();
    }
  }
  ctx.textAlign = "left";
  }

  // seta norte
  if (pers.norte) {
  const nx = Q.x + Q.w - 15 * MM, ny = Q.y + 3 * MM;
  caixa(ctx, nx / MM, ny / MM, 12, 15, "rgba(255,255,255,0.85)", "#999", 0.15);
  ctx.fillStyle = "#222"; ctx.beginPath();
  ctx.moveTo(nx + 6 * MM, ny + 4 * MM); ctx.lineTo(nx + 9 * MM, ny + 13 * MM); ctx.lineTo(nx + 6 * MM, ny + 11 * MM); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#222"; ctx.lineWidth = 0.25 * MM; ctx.beginPath();
  ctx.moveTo(nx + 6 * MM, ny + 4 * MM); ctx.lineTo(nx + 3 * MM, ny + 13 * MM); ctx.lineTo(nx + 6 * MM, ny + 11 * MM); ctx.closePath(); ctx.fill(); ctx.stroke();
  fonte(ctx, 8, true); ctx.fillStyle = "#222"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("N", nx + 6 * MM, ny + 2.2 * MM); ctx.textAlign = "left";
  }

  // barra de escala
  if (pers.escala) {
  const seg = passoEscala(Q.w * geo.mPorPx);
  const segPx = seg / geo.mPorPx;
  const bx = Q.x + 5 * MM, by = Q.y + Q.h - 9 * MM;
  caixa(ctx, QUADRO.x + 3, QUADRO.y + QUADRO.h - 16, Math.max(40, (segPx * 4) / MM + 14), 13, "rgba(255,255,255,0.85)", "#999", 0.15);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? "#fff" : "#222"; ctx.fillRect(bx + i * segPx, by, segPx, 1.8 * MM);
  }
  ctx.strokeStyle = "#222"; ctx.lineWidth = 0.2 * MM; ctx.strokeRect(bx, by, segPx * 4, 1.8 * MM);
  fonte(ctx, 7); ctx.fillStyle = "#222"; ctx.textBaseline = "bottom"; ctx.textAlign = "center";
  const unidade = seg * 4 >= 1000 ? "km" : "m";
  for (let i = 0; i <= 4; i++) {
    const v = unidade === "km" ? (seg * i) / 1000 : seg * i;
    ctx.fillText(`${String(Number(v.toFixed(3))).replace(".", ",")}${i === 4 ? " " + unidade : ""}`, bx + i * segPx, by - 0.8 * MM);
  }
  ctx.textAlign = "left"; ctx.textBaseline = "top"; fonte(ctx, 6.5);
  const escalaNum = Math.round((geo.mPorPx * DPI / 0.0254) / 100) * 100;
  ctx.fillText(`Escala aprox. 1:${escalaNum.toLocaleString("pt-BR")}`, bx, by + 2.8 * MM);
  }

  if (pers.referencias) desenharReferencias(ctx, QUADRO.x, QUADRO.y + QUADRO.h + 5, QUADRO.w, 202 - (QUADRO.y + QUADRO.h + 5));

  // painel lateral: situação no Brasil
  const px = 207, pw = 83;
  ctx.textBaseline = "top";
  if (pers.situacao) {
    caixa(ctx, px, 26, pw, 44);
    fonte(ctx, 7.5, true); ctx.fillStyle = pers.cabecalho; ctx.textBaseline = "top";
    ctx.fillText("Situação no Brasil", (px + 2) * MM, 27.3 * MM);
    try { desenharSituacao(ctx, await malhaUFs(), (px + 1.5) * MM, 31 * MM, (pw - 3) * MM, 38 * MM); } catch (e) { /* sem situação */ }
  }

  // legenda (o espaçamento se ajusta ao número de classes)
  const LEG = pers.situacao ? { y: 72, h: 81 } : { y: 26, h: 127 };
  caixa(ctx, px, LEG.y, pw, LEG.h);
  fonte(ctx, 9, true); ctx.fillStyle = pers.cabecalho;
  ctx.fillText("LEGENDA", (px + 4) * MM, (LEG.y + 3) * MM);
  const quadro = temaEstado.id ? temaEstado.quadro : null;
  const hQuadro = !quadro ? 0 : quadro.tipo === "climograma" ? 36 : 6 + quadro.linhas.length * 3.1;
  const itens = itensLegenda();
  const area = LEG.h - 10 - hQuadro - (hQuadro ? 2 : 0);
  let n = itens.length, passoL = Math.min(6.5, area / Math.max(1, n));
  if (passoL < 3.4) { n = Math.floor(area / 3.4) - 1; passoL = 3.4; }
  const esc = Math.min(1, passoL / 6.5) ** 0.7;
  let ly = LEG.y + 10;
  for (const it of itens.slice(0, n)) {
    if (it.tipo === "titulo") {  // subtítulo do tema dentro da legenda
      fonte(ctx, 7.6 * Math.max(0.82, esc), true); ctx.fillStyle = pers.cabecalho; ctx.textBaseline = "middle";
      ctx.fillText(cortar(ctx, it.rotulo, (pw - 8) * MM), (px + 4) * MM, (ly + 1.8 * esc) * MM);
      ctx.textBaseline = "top";
      ly += passoL;
      continue;
    }
    desenharSimbolo(ctx, it, (px + 4) * MM, ly * MM, esc);
    fonte(ctx, 7.5 * Math.max(0.78, esc)); ctx.fillStyle = COR.texto; ctx.textBaseline = "middle";
    ctx.fillText(cortar(ctx, it.rotulo, (pw - 15) * MM), (px + 4 + 8 * esc + 2) * MM, (ly + 1.8 * esc) * MM);
    ctx.textBaseline = "top";
    ly += passoL;
  }
  if (itens.length > n) {
    fonte(ctx, 6.2); ctx.fillStyle = COR.texto;
    ctx.fillText(`… e mais ${itens.length - n} classes (veja o pacote do QGIS)`, (px + 4) * MM, ly * MM);
  }
  if (quadro) {
    const qy = LEG.y + LEG.h - hQuadro - 1;
    ctx.strokeStyle = "#ccc"; ctx.lineWidth = 0.2 * MM;
    ctx.beginPath(); ctx.moveTo((px + 3) * MM, (qy - 1) * MM); ctx.lineTo((px + pw - 3) * MM, (qy - 1) * MM); ctx.stroke();
    fonte(ctx, 6.8, true); ctx.fillStyle = pers.cabecalho; ctx.textBaseline = "top";
    ctx.fillText(cortar(ctx, quadro.titulo, (pw - 6) * MM), (px + 3) * MM, qy * MM);
    if (quadro.tipo === "climograma") {
      desenharClimograma(ctx, (px + 1) * MM, (qy + 3.5) * MM, (pw - 2) * MM, 28 * MM, quadro.dados, MM / 4.3);
      fonte(ctx, 5.8); ctx.fillStyle = COR.texto;
      ctx.fillText(quadro.rodape, (px + 3) * MM, (qy + 31.8) * MM);
    } else {
      quadro.linhas.forEach(([a, b], i) => {
        fonte(ctx, 6.4, true); ctx.fillStyle = COR.texto; ctx.fillText(a, (px + 4) * MM, (qy + 4 + i * 3.1) * MM);
        fonte(ctx, 6.4); ctx.fillText(b, (px + 18) * MM, (qy + 4 + i * 3.1) * MM);
      });
    }
  }

  // dados e fontes
  caixa(ctx, px, 155, pw, 47, "#f7f5ec");
  const lat = estado.ponto[1], lon = estado.ponto[0];
  const linhas = [
    ["Empreendimento", $("empreendimento").value.trim() || "(não informado)"], ["Endereço", $("endereco").value],
    ["Coordenadas", `${dms(lat, "lat")} / ${dms(lon, "lon")}` + (window.utmSirgas ? (() => { const u = window.utmSirgas(lon, lat);
      return ` · UTM ${u.z}${u.h} E ${fmtN(Math.round(u.E))} N ${fmtN(Math.round(u.N))}`; })() : "")],
    ["Município", estado.municipio ? `${estado.municipio.nome}/${estado.municipio.uf}` : ""],
    ...(temaEstado.id ? temaEstado.info.slice(0, 2) : []),
    ["Observações", $("observacoes").value.trim()],
    ["Responsável", $("responsavel").value.trim() || "(não informado)"], ["Data", $("data").value],
    ...(["queimadas"].includes(temaEstado.id) || ["goes", "viirs"].includes($("base").value)
      ? [["Consulta aos dados em tempo real", new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })]] : []),
  ].filter(([, v]) => v);
  let ty = 157 * MM;
  for (const [r, v] of linhas) {
    fonte(ctx, 6.6, true); ctx.fillStyle = COR.texto;
    const w = ctx.measureText(`${r}: `).width;
    ctx.fillText(`${r}: `, (px + 2) * MM, ty);
    fonte(ctx, 6.6);
    const partes = quebrar(ctx, v, (pw - 4) * MM - w);
    partes.forEach((t, i) => ctx.fillText(t, (px + 2) * MM + (i ? 0 : w), ty + i * 3.1 * MM));
    ty += partes.length * 3.1 * MM + 0.4 * MM;
  }
  const fontes = `Visualização em Web Mercator; coordenadas geográficas em SIRGAS 2000 e ponto também em UTM SIRGAS 2000. ` +
    `Ausência de feição no mapa não é ausência em campo: o mapa subsidia e não substitui a vistoria nem o termo de referência do órgão. ` +
    (pers.referencias ? "Fontes no quadro de referências. Gerado com GeoMapa QGIS." : "") +
    (pers.referencias ? "" : (temaEstado.id ? `Tema: ${TEMAS[temaEstado.id].fonte}. ` : "") +
    `Fundo: ${creditoFundo()}` + (camadas.municipio.getSource().getFeatures().length ? "; limite municipal: IBGE" : "") +
    `. Gerado com GeoMapa QGIS.`);
  let tamF = 6.3, linhasF;
  do { fonte(ctx, tamF); linhasF = quebrar(ctx, fontes, (pw - 4) * MM); tamF -= 0.3; }
  while (ty + 1.5 * MM + linhasF.length * (tamF + 0.3) * 0.46 * MM > 201 * MM && tamF > 4.6);
  const altF = (tamF + 0.3) * 0.46 * MM;
  ty = Math.max(ty + 1.5 * MM, 201 * MM - linhasF.length * altF);
  for (const t of linhasF) { ctx.fillText(t, (px + 2) * MM, ty); ty += altF; }
  return cv;
}

function desenharSituacao(ctx, ufs, x, y, w, h) {
  const bb = [-74.5, -34.5, -34.0, 5.8];
  const k = Math.min(w / (bb[2] - bb[0]), h / (bb[3] - bb[1]));
  const ox = x + (w - (bb[2] - bb[0]) * k) / 2, oy = y + (h - (bb[3] - bb[1]) * k) / 2;
  const P = ([lo, la]) => [ox + (lo - bb[0]) * k, oy + (bb[3] - la) * k];
  ctx.fillStyle = "#eeeeee"; ctx.strokeStyle = "#9e9e9e"; ctx.lineWidth = 0.15 * MM;
  for (const f of ufs.features) {
    const polis = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poli of polis) {
      ctx.beginPath();
      for (const anel of poli) anel.forEach((c, i) => { const [a, b] = P(c); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
      ctx.fill(); ctx.stroke();
    }
  }
  const [a, b] = P(estado.ponto);
  pontoCanvas(ctx, a, b, 1.6 * MM, 0.4 * MM);
}

function itensLegenda() {
  const nm = nomesAreas();
  const it = [{ tipo: "ponto", rotulo: $("rotulo").value.trim() || $("empreendimento").value.trim() || "Empreendimento" }];
  const adaVisivel = estado.lote && (() => {  // na escala regional a ADA vira um pixel: fica fora da legenda
    const e = fmtGeo.readFeature(estado.lote).getGeometry().getExtent();
    return Math.max(ol.extent.getWidth(e), ol.extent.getHeight(e)) / mapa.getView().getResolution() >= 4;
  })();
  if (adaVisivel) it.push({ tipo: "area", fill: rgbaHex(pers.ada, 0.6), stroke: escurecer(pers.ada), rotulo: nm.ada });
  if (modelo() === "influencia") {
    it.push({ tipo: "area", fill: rgbaHex(pers.aid, 0.35), stroke: escurecer(pers.aid), rotulo: nm.aid });
    it.push({ tipo: "area", fill: rgbaHex(pers.aii, 0.35), stroke: escurecer(pers.aii), rotulo: nm.aii });
  }
  if (camadas.municipio.getSource().getFeatures().length)
    it.push({ tipo: "area", fill: "rgba(255,255,255,0)", stroke: "#111", rotulo: `Limite municipal – ${estado.municipio.nome}` });
  if (typeof itensProjeto === "function") it.push(...itensProjeto());
  if (temaEstado.id && temaEstado.legenda.length) it.push({ tipo: "titulo", rotulo: TEMAS[temaEstado.id].nome }, ...temaEstado.legenda);
  return it;
}

function desenharSimbolo(ctx, it, x, y, e = 1) {
  if (it.tipo === "ponto") { pontoCanvas(ctx, x + 3 * MM * e, y + 1.8 * MM * e, 1.7 * MM * e, 0.5 * MM); return; }
  if (it.tipo === "bola") {
    ctx.fillStyle = it.fill; ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.35 * MM;
    ctx.beginPath(); ctx.arc(x + 4 * MM * e, y + 1.8 * MM * e, 1.3 * MM * e, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    return;
  }
  if (it.tipo === "marca") {
    ctx.fillStyle = it.fill; ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.3 * MM;
    ctx.beginPath(); ctx.moveTo(x + 4 * MM * e, y); ctx.lineTo(x + 6.2 * MM * e, y + 3.6 * MM * e); ctx.lineTo(x + 1.8 * MM * e, y + 3.6 * MM * e);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    return;
  }
  if (it.tipo === "linha") {
    ctx.strokeStyle = it.stroke; ctx.lineWidth = 0.7 * MM * e; ctx.setLineDash(it.tracejado ? [1.4 * MM, 0.8 * MM] : []);
    ctx.beginPath(); ctx.moveTo(x, y + 1.8 * MM * e); ctx.lineTo(x + 8 * MM * e, y + 1.8 * MM * e); ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  ctx.fillStyle = it.fill || it.cor; ctx.fillRect(x, y, 8 * MM * e, 3.6 * MM * e);
  ctx.strokeStyle = it.stroke || "#888"; ctx.lineWidth = 0.3 * MM; ctx.strokeRect(x, y, 8 * MM * e, 3.6 * MM * e);
}

function cortar(ctx, t, larg) {
  t = String(t);
  if (ctx.measureText(t).width <= larg) return t;
  while (t.length > 3 && ctx.measureText(t + "…").width > larg) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

function nomeArquivo(ext) {
  // municipio_tema_aaaammdd (ou o nome do empreendimento, se preenchido)
  const limpa = (t, n) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, n);
  const d = new Date(), dia = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const partes = [limpa($("empreendimento").value, 30) || limpa(estado.municipio?.nome, 30), limpa(temaEstado.id || modelo(), 20), dia].filter(Boolean);
  return `${partes.join("_") || "mapa"}.${ext}`;
}

function baixar(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

async function comBotao(id, rotulo, fn) {
  const b = $(id), txt = b.textContent;
  for (const x of ["btn-png", "btn-pdf", "btn-qgis"]) $(x).disabled = true;
  b.textContent = rotulo;
  status("Preparando o arquivo… o fundo do mapa é baixado em alta resolução (relevo e satélite podem levar até 2 minutos).");
  try { await fn(); status("Arquivo pronto. Confira a pasta de downloads."); }
  catch (e) { console.error(e); status(`Não foi possível gerar o arquivo: ${e.message}`, true); }
  finally { b.textContent = txt; for (const x of ["btn-png", "btn-pdf", "btn-qgis"]) $(x).disabled = !estado.ponto; b.disabled = false; }
}

async function exportarPNG() {
  const cv = await montarLayout();
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  baixar(blob, nomeArquivo("png"));
}

async function exportarPDF() {
  const cv = await montarLayout();
  const pdf = new jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  pdf.addImage(cv.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 297, 210);
  pdf.setProperties({ title: $("titulo").value, creator: "GeoMapa QGIS" });
  pdf.save(nomeArquivo("pdf"));
}

/* ── pacote para o QGIS ───────────────────────────────────────────────── */

async function exportarQGIS() {
  const zip = new JSZip();
  const g = geometrias();
  const fc = (f) => JSON.stringify(turf.featureCollection([f]));
  const rot = $("rotulo").value.trim();
  zip.file("camadas/ponto.geojson", fc(turf.point(estado.ponto, { nome: rot || $("empreendimento").value || "Empreendimento" })));
  if (estado.lote) zip.file("camadas/lote.geojson", fc(estado.lote));
  if (modelo() === "influencia") {
    zip.file("camadas/aid.geojson", fc(turf.feature(g.aid.geometry, { area: "AID" })));
    zip.file("camadas/aii.geojson", fc(turf.feature(g.aii.geometry, { area: "AII" })));
  }
  if (estado.municipio?.feature)   // vai no pacote mesmo com o limite desligado na tela
    zip.file("camadas/municipio.geojson", fc(turf.feature(estado.municipio.feature.geometry,
      { nome: estado.municipio.nome, uf: estado.municipio.uf, codigo_ibge: estado.municipio.feature.properties.codarea })));
  try { zip.file("camadas/brasil_ufs.geojson", JSON.stringify(await malhaUFs())); } catch (e) { /* situação opcional */ }
  const v = mapa.getView();
  const ext = ol.proj.transformExtent(v.calculateExtent(mapa.getSize()), "EPSG:3857", "EPSG:4326").map((n) => Number(n.toFixed(6)));
  const cfg = {
    titulo: $("titulo").value, subtitulo: $("subtitulo").value, empreendimento: $("empreendimento").value,
    endereco: $("endereco").value, responsavel: $("responsavel").value, data: $("data").value,
    rotulo_ponto: rot, nome_ponto: rot || "Empreendimento", modelo: modelo(), base: $("base").value,
    base_xyz: (() => { const f = fundo($("base").value); return { nome: f.nome, url: f.url.replace("{a-d}", "a"), zmax: f.max, credito: creditoFundo() }; })(),
    centro: estado.ponto, extent: ext, raios: raios(), nomes: nomesAreas(),
    municipio: estado.municipio ? `${estado.municipio.nome}/${estado.municipio.uf}` : "",
    gerado_em: new Date().toISOString(),
  };
  cfg.tema = await arquivosTemaQGIS(zip);
  if (typeof arquivosProjetoQGIS === "function") cfg.projeto = arquivosProjetoQGIS(zip);
  cfg.observacoes = $("observacoes").value.trim();
  cfg.referencias = pers.referencias ? referencias() : [];
  cfg.estilo = { ...pers, logo: undefined };
  if (pers.logo) { zip.file("logo.png", pers.logo.split(",")[1], { base64: true }); cfg.logo = "logo.png"; }
  zip.file("mapa.json", JSON.stringify(cfg, null, 1));
  const script = await (await fetch("gerar_mapa_qgis.py")).text();
  zip.file("gerar_mapa_qgis.py", script);
  zip.file("LEIA-ME.txt", [
    "PACOTE PARA O QGIS – GeoMapa QGIS",
    "",
    "1. Descompacte este arquivo numa pasta.",
    "2. Abra o QGIS (versão 3.22 ou mais nova).",
    "3. Menu Complementos > Terminal Python > botão 'Mostrar editor'.",
    "4. No editor, abra gerar_mapa_qgis.py e clique em 'Executar script'.",
    "",
    "O QGIS carrega as camadas, cria um layout de impressão A4 (título, mapa, situação no Brasil,",
    "legenda, escala, norte, grade de coordenadas e dados) e salva nesta pasta:",
    "  mapa.pdf, mapa.png e mapa.qgz (projeto editável).",
    "",
    "Conteúdo:",
    "  mapa.json          textos, enquadramento, tipo de mapa e fundo escolhidos no site",
    "  camadas/*.geojson  ponto, lote, AID/AII, limite municipal (IBGE) e UFs (situação)",
    ...(temaEstado.id ? [
      "  camadas/tema.*     camada temática (" + TEMAS[temaEstado.id].nome + "): GeoJSON com a cor de cada classe",
      "                     ou imagem georreferenciada (PNG + PGW, EPSG:3857) do enquadramento",
      ...(temaEstado.quadro?.tipo === "climograma" ? ["  climograma.png/.csv normais mensais de temperatura e chuva no ponto (ERA5, 1991–2020)"] : []),
      "",
      "Fonte do tema: " + TEMAS[temaEstado.id].fonte + ".",
    ] : [""]),
    "Fundo: " + creditoFundo() + "; malhas territoriais: IBGE.",
  ].join("\r\n"));
  baixar(await zip.generateAsync({ type: "blob", compression: "DEFLATE" }), nomeArquivo("zip").replace(".zip", "_qgis.zip"));
}

/* ── trava do ponto ───────────────────────────────────────────────────── */

const CHAVE_TRAVA = "geomapa_trava";
function salvarTrava() {
  try {
    if (estado.travado && estado.ponto) localStorage.setItem(CHAVE_TRAVA, JSON.stringify({ ponto: estado.ponto, lote: estado.lote }));
    else localStorage.removeItem(CHAVE_TRAVA);
  } catch (e) { /* navegador sem armazenamento: a trava vale só nesta aba */ }
}
function avisoTrava() {
  if (estado.ponto) { $("lat").value = estado.ponto[1]; $("lon").value = estado.ponto[0]; }
  $("info-local").classList.add("erro");
  $("info-local").textContent = "O ponto está travado. Desmarque “Travar o ponto” para mudar o local.";
  setTimeout(() => $("info-local").classList.remove("erro"), 2500);
}
function travar(sim) {
  estado.travado = !!sim && !!estado.ponto;
  mostrarTrava();
  salvarTrava();
}
function mostrarTrava() {
  $("travar").checked = estado.travado;
  $("lat").readOnly = $("lon").readOnly = estado.travado;
  botaoTrava.innerHTML = (estado.travado
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Ponto travado'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>Ponto livre');
  botaoTrava.classList.toggle("ligada", estado.travado);
  botaoTrava.title = estado.travado ? "Clique para destravar o ponto" : "Clique para travar o ponto no lugar";
  botaoTrava.disabled = !estado.ponto;
}
const botaoTrava = document.createElement("button");
botaoTrava.type = "button";
botaoTrava.addEventListener("click", () => travar(!estado.travado));
{
  const div = document.createElement("div");
  div.className = "ol-unselectable ol-control trava-mapa";
  div.appendChild(botaoTrava);
  mapa.addControl(new ol.control.Control({ element: div }));
}

/* ── ADA: desenhar, editar, apagar e baixar ───────────────────────────── */

const ada = { draw: null, modify: null };
const zoomDuplo = mapa.getInteractions().getArray().find((i) => i instanceof ol.interaction.DoubleClickZoom);

let tmZoomDuplo = null;
function pararADA() {
  if (ada.draw) { mapa.removeInteraction(ada.draw); ada.draw = null; }
  if (ada.modify) { mapa.removeInteraction(ada.modify); ada.modify = null; }
  clearTimeout(tmZoomDuplo);
  tmZoomDuplo = setTimeout(() => { if (!ada.draw && zoomDuplo) zoomDuplo.setActive(true); }, 300);  // o duplo clique que fecha o polígono não deve dar zoom
  $("mapa").classList.remove("desenhando");
  infoADA();
}

function desenharADA() {
  if (ada.draw) { pararADA(); return; }  // o botão vira "Cancelar"
  pararADA();
  ada.draw = new ol.interaction.Draw({ type: "Polygon" });
  ada.draw.on("drawend", (e) => {
    const g = fmtGeo.writeFeatureObject(e.feature);
    setTimeout(pararADA, 0);
    definirADA(turf.feature(g.geometry, { nome: "ADA" }));
  });
  clearTimeout(tmZoomDuplo);
  if (zoomDuplo) zoomDuplo.setActive(false);
  mapa.addInteraction(ada.draw);
  $("mapa").classList.add("desenhando");
  infoADA();
}

function editarADA() {
  if (ada.modify) { pararADA(); return; }
  pararADA();
  if (!estado.lote) return;
  ada.modify = new ol.interaction.Modify({ source: camadas.lote.getSource() });
  ada.modify.on("modifyend", (e) => {
    const g = fmtGeo.writeFeatureObject(e.features.item(0));
    definirADA(turf.feature(g.geometry, { nome: "ADA" }), true);
  });
  mapa.addInteraction(ada.modify);
  infoADA();
}

async function definirADA(f, edicao) {
  if (!f || turf.area(f) < 1) return;
  estado.lote = f;
  if (!estado.ponto) {
    const c = turf.pointOnFeature(f).geometry.coordinates;
    await definirPonto(c[0], c[1], "ada");
  } else desenhar(false);
  if (edicao && ada.modify) {  // desenhar() recriou a feição: a edição continua na nova
    mapa.removeInteraction(ada.modify);
    ada.modify = null;
    editarADA();
  }
  salvarTrava();
  if (temaEstado.id) agendarTema();
}

function apagarADA() {
  pararADA();
  estado.lote = null;
  desenhar(false);
  salvarTrava();
  if (temaEstado.id) agendarTema();
}

function textoArea(f) {
  const a = turf.area(f);
  return a >= 10000 ? `${fmtN(a / 10000, 2)} ha` : `${fmtN(a)} m²`;
}

function infoADA() {
  const tem = !!estado.lote;
  $("btn-ada").textContent = ada.draw ? "Cancelar desenho" : tem ? "Desenhar de novo" : "Desenhar ADA";
  $("btn-ada").classList.toggle("ativo", !!ada.draw);
  $("btn-ada-editar").textContent = ada.modify ? "Concluir edição" : "Editar vértices";
  $("btn-ada-editar").classList.toggle("ativo", !!ada.modify);
  for (const id of ["btn-ada-editar", "btn-ada-apagar", "btn-ada-kml", "btn-ada-utm"]) $(id).disabled = !tem;
  const el = $("info-ada");
  el.classList.remove("erro");
  if (ada.draw) { el.textContent = "Clique nos cantos da área; duplo clique (ou clique no primeiro vértice) fecha o polígono. Backspace desfaz o último vértice; Esc cancela."; return; }
  if (ada.modify) { el.textContent = "Arraste os vértices; clique numa borda para criar um vértice; Alt + clique apaga um vértice."; return; }
  if (!tem) { el.textContent = "Desenhe o polígono do terreno ou da obra direto no mapa (ou carregue o KML acima)."; return; }
  const per = turf.length(turf.polygonToLine(estado.lote), { units: "meters" });
  const muitos = turf.coordAll(estado.lote).length > 5000;
  const cruza = !muitos && turf.kinks(estado.lote).features.length > 0;
  el.textContent = `ADA: ${textoArea(estado.lote)} · perímetro de ${fmtN(per)} m` + (cruza ? ". Atenção: as bordas se cruzam; corrija em “Editar vértices”."
    : muitos ? " (lote muito detalhado: autointerseção não conferida)." : ".");
  el.classList.toggle("erro", cruza);
}

function baixarKMLADA() {
  if (!estado.lote) return;
  const escX = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const anel = (r) => `<LinearRing><coordinates>${r.map((c) => `${c[0].toFixed(7)},${c[1].toFixed(7)},0`).join(" ")}</coordinates></LinearRing>`;
  const poli = (p) => `<Polygon><outerBoundaryIs>${anel(p[0])}</outerBoundaryIs>${p.slice(1).map((r) => `<innerBoundaryIs>${anel(r)}</innerBoundaryIs>`).join("")}</Polygon>`;
  const g = estado.lote.geometry;
  const geom = g.type === "Polygon" ? poli(g.coordinates) : `<MultiGeometry>${g.coordinates.map(poli).join("")}</MultiGeometry>`;
  const nome = `ADA – ${$("empreendimento").value.trim() || $("rotulo").value.trim() || "empreendimento"}`;
  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escX(nome)}</name>
<Style id="ada"><LineStyle><color>ff0c41c2</color><width>2</width></LineStyle><PolyStyle><color>99008cff</color></PolyStyle></Style>
<Placemark><name>${escX(nome)}</name><description>Área: ${escX(textoArea(estado.lote))}. Gerado no GeoMapa QGIS.</description><styleUrl>#ada</styleUrl>${geom}</Placemark>
${estado.ponto ? `<Placemark><name>${escX($("rotulo").value.trim() || "Ponto")}</name><Point><coordinates>${estado.ponto[0]},${estado.ponto[1]},0</coordinates></Point></Placemark>` : ""}
</Document></kml>`;
  baixar(new Blob([kml], { type: "application/vnd.google-earth.kml+xml" }), nomeArquivo("kml").replace(".kml", "_ADA.kml"));
}

$("btn-ada").addEventListener("click", desenharADA);
$("btn-ada-editar").addEventListener("click", editarADA);
$("btn-ada-apagar").addEventListener("click", apagarADA);
$("btn-ada-kml").addEventListener("click", baixarKMLADA);
$("travar").addEventListener("change", (e) => {
  if (e.target.checked && !estado.ponto) { e.target.checked = false; $("info-local").textContent = "Marque o ponto antes de travar."; return; }
  travar(e.target.checked);
});
document.addEventListener("keydown", (e) => {
  if (!ada.draw && !ada.modify) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (e.key === "Escape") { e.preventDefault(); pararADA(); }
  else if (e.key === "Backspace" && ada.draw) { e.preventDefault(); ada.draw.removeLastPoint(); }
});

/* ── símbolos de legenda em SVG e legenda flutuante no mapa ─────────── */

function simboloHTML(it) {
  const e = (c) => String(c || "#888").replace(/"/g, "");
  if (it.tipo === "ponto") {
    const n = { quadrado: 4, triangulo: 3, estrela: 10 }[pers.simbolo] || 0;
    let forma = '<circle cx="11" cy="7" r="5"/>';
    if (n) {
      const pts = [];
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (pers.simbolo === "quadrado" ? Math.PI / 4 : 0) + (i * 2 * Math.PI) / n;
        const r = pers.simbolo === "estrela" ? (i % 2 ? 2.6 : 6.4) : pers.simbolo === "quadrado" ? 6 : 6.4;
        pts.push(`${(11 + r * Math.cos(ang)).toFixed(1)},${(7.5 + r * Math.sin(ang)).toFixed(1)}`);
      }
      forma = `<polygon points="${pts.join(" ")}"/>`;
    }
    return `<svg viewBox="0 0 22 14" class="sim"><g fill="${e(pers.ponto)}" stroke="#fff" stroke-width="1.2">${forma}</g></svg>`;
  }
  if (it.tipo === "bola") return `<svg viewBox="0 0 22 14" class="sim"><circle cx="11" cy="7" r="4.6" fill="${e(it.fill)}" stroke="#fff" stroke-width="1.2"/></svg>`;
  if (it.tipo === "marca") return `<svg viewBox="0 0 22 14" class="sim"><polygon points="11,1.5 17,12.5 5,12.5" fill="${e(it.fill)}" stroke="#fff" stroke-width="1"/></svg>`;
  if (it.tipo === "linha") return `<svg viewBox="0 0 22 14" class="sim"><line x1="1" y1="7" x2="21" y2="7" stroke="${e(it.stroke)}" stroke-width="2.6"${it.tracejado ? ' stroke-dasharray="4 3"' : ""}/></svg>`;
  return `<svg viewBox="0 0 22 14" class="sim"><rect x="1.5" y="2" width="19" height="10" rx="1" fill="${e(it.fill || it.cor)}" stroke="${e(it.stroke || "#888")}" stroke-width="1.2"/></svg>`;
}
function listaLegendaHTML(itens) {
  return itens.map((it) => it.tipo === "titulo" ? `<li class="tit">${esc(it.rotulo)}</li>` : `<li>${simboloHTML(it)}<span>${esc(it.rotulo)}</span></li>`).join("");
}
const legendaMapa = document.createElement("div");
legendaMapa.className = "ol-unselectable ol-control legenda-mapa";
legendaMapa.innerHTML = '<button type="button" class="leg-topo" aria-expanded="true">Legenda <span>▾</span></button><ul class="leg-lista"></ul>';
legendaMapa.querySelector(".leg-topo").addEventListener("click", () => {
  const aberta = legendaMapa.classList.toggle("fechada");
  legendaMapa.querySelector(".leg-topo").setAttribute("aria-expanded", String(!aberta));
});
mapa.addControl(new ol.control.Control({ element: legendaMapa }));
if (window.matchMedia("(max-width: 860px)").matches) {  // no celular a legenda começa recolhida
  legendaMapa.classList.add("fechada");
  legendaMapa.querySelector(".leg-topo").setAttribute("aria-expanded", "false");
}
function atualizarLegendaMapa() {
  const itens = estado.ponto ? itensLegenda() : (temaEstado.id && temaEstado.legenda.length ? [{ tipo: "titulo", rotulo: TEMAS[temaEstado.id].nome }, ...temaEstado.legenda] : []);
  legendaMapa.hidden = !itens.length;
  legendaMapa.querySelector(".leg-lista").innerHTML = listaLegendaHTML(itens.slice(0, 40));
}

/* ── referências (quadro abaixo do mapa) ──────────────────────────────── */

const REF = {
  ibge: "IBGE. Malhas territoriais (API de malhas, v3). Rio de Janeiro: IBGE.",
  osm: "OPENSTREETMAP. Dados © colaboradores do OpenStreetMap, licença ODbL.",
  cf: "BRASIL. Lei nº 12.651, de 25 de maio de 2012 (Código Florestal).",
  chelsa: "KARGER, D. N. et al. Climatologies at high resolution for the earth's land surface areas (CHELSA). Scientific Data, v. 4, 170122, 2017. Versão 2.1 (1981–2010).",
  era5: "HERSBACH, H. et al. The ERA5 global reanalysis. Quarterly Journal of the Royal Meteorological Society, v. 146, p. 1999–2049, 2020 (dados via Open-Meteo).",
  srtm: "MAPZEN; AWS. Terrain Tiles (SRTM/NASA, ~30 m). Registry of Open Data on AWS.",
};
const REFS_TEMA = {
  influencia: ["BRASIL. Resolução CONAMA nº 001, de 23 de janeiro de 1986, art. 5º, III (área de influência do projeto)."],
  uso: ["ESRI; IMPACT OBSERVATORY; MICROSOFT. Sentinel-2 10 m Land Use/Land Cover (2024). Esri Living Atlas."],
  hidrografia: ["ANA. Base Hidrográfica Ottocodificada e massas d'água. Sistema Nacional de Informações sobre Recursos Hídricos (SNIRH).",
    "FBDS. Mapeamento em alta resolução de hidrografia e APP (Alagoas). Rio de Janeiro: FBDS.", REF.osm, REF.cf],
  protegidas: ["ICMBio. Unidades de conservação federais e Cadastro Nacional de Informações Espeleológicas (CANIE). INDE.",
    "ANA/SNIRH. Unidades de conservação estaduais e municipais (MMA) e terras indígenas (FUNAI).",
    "BRASIL. Resolução CONAMA nº 428/2010 (zona de amortecimento) e nº 347/2004 (patrimônio espeleológico)."],
  prioritarias: ["BRASIL. Ministério do Meio Ambiente. Portaria MMA nº 463/2018: Áreas Prioritárias para a Conservação, Uso Sustentável e Repartição de Benefícios da Biodiversidade (2ª atualização). Dados: INDE/ICMBio."],
  relevo: [REF.srtm, "ESRI. World Hillshade."],
  declividade: [REF.srtm, "EMBRAPA. Súmula da 10ª Reunião Técnica de Levantamento de Solos. Rio de Janeiro: SNLCS, 1979 (classes de relevo)."],
  solos: ["IBGE. Banco de Dados de Informações Ambientais (BDiA): pedologia 1:250.000.",
    "SANTOS, H. G. et al. Sistema Brasileiro de Classificação de Solos. 5. ed. Brasília: Embrapa, 2018."],
  geologia: ["SGB/CPRM. Mapa geológico do Brasil 1:1.000.000: litoestratigrafia (GeoSGB). Serviço Geológico do Brasil."],
  koppen: [REF.chelsa, REF.era5], precipitacao: [REF.chelsa, REF.era5], temperatura: [REF.chelsa, REF.era5],
  ar: ["NASA GIBS. MERRA-2 aerosol optical thickness (550 nm).", "COPERNICUS. Atmosphere Monitoring Service (CAMS), via Open-Meteo.",
    "OMS. WHO global air quality guidelines. Genebra: World Health Organization, 2021."],
  biomas: ["IBGE. Biomas e sistema costeiro-marinho do Brasil: compatível com a escala 1:250 000. Rio de Janeiro: IBGE, 2019."],
  saneamento: ["CASAL. Plano de Negócios 2024. Maceió: Companhia de Saneamento de Alagoas, 2024.",
    "AGÊNCIA iNFRA. Concessão de saneamento em Alagoas recebe mais seis municípios no bloco. 1º set. 2025.", REF.osm],
  car: ["SFB. Sistema Nacional de Cadastro Ambiental Rural (SICAR): base pública de imóveis. Serviço Florestal Brasileiro.", REF.cf],
  acesso: ["OSRM. Open Source Routing Machine (rotas sobre o OpenStreetMap).", "NOMINATIM. Geocodificação do OpenStreetMap.", REF.osm],
  entorno: [REF.osm + " Equipamentos sociais consultados pela Overpass API."],
};
function referencias() {
  const m = modelo(), l = [...(REFS_TEMA[m] || (TEMAS[m] ? [TEMAS[m].fonte + "."] : []))];
  l.push(`Mapa de fundo: ${creditoFundo()}.`);
  l.push(REF.ibge);
  return [...new Set(l)];
}
function desenharReferencias(ctx, x, y, w, h) {
  caixa(ctx, x, y, w, h, "#fff", "#999", 0.2);
  fonte(ctx, 7, true); ctx.fillStyle = pers.cabecalho; ctx.textBaseline = "top"; ctx.textAlign = "left";
  ctx.fillText("REFERÊNCIAS", (x + 2) * MM, (y + 1.3) * MM);
  const texto = referencias().map((r, i) => `[${i + 1}] ${r}`).join("   ");
  let t = 6.2, linhas, alt;
  do { fonte(ctx, t); linhas = quebrar(ctx, texto, (w - 4) * MM); alt = (t + 0.4) * 0.42; t -= 0.25; }
  while (linhas.length * alt > h - 5.5 && t > 4.2);
  ctx.fillStyle = COR.texto;
  linhas.forEach((ln, i) => ctx.fillText(ln, (x + 2) * MM, (y + 4.8 + i * alt) * MM));
}

/* ── coordenadas UTM dos vértices da ADA ──────────────────────────────── */

// SIRGAS 2000 (elipsoide GRS80) para UTM, no fuso indicado
function paraUTM(lon, lat, zona) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const lon0 = (((zona - 1) * 6 - 180 + 3) * Math.PI) / 180, fi = (lat * Math.PI) / 180, la = (lon * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(fi) ** 2), T = Math.tan(fi) ** 2, C = ep2 * Math.cos(fi) ** 2, A = Math.cos(fi) * (la - lon0);
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * fi - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * fi)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * fi) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * fi));
  const E = k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5) / 120) + 500000;
  let Nn = k0 * (M + N * Math.tan(fi) * (A ** 2 / 2 + ((5 - T + 9 * C + 4 * C ** 2) * A ** 4) / 24 + ((61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6) / 720));
  if (lat < 0) Nn += 10000000;
  return [E, Nn];
}

function baixarUTMADA() {
  if (!estado.lote) return;
  const c = turf.centroid(estado.lote).geometry.coordinates;
  const zona = Math.floor((c[0] + 180) / 6) + 1, sul = c[1] < 0;
  const epsg = (sul ? 31960 : 31954) + zona;
  const n = (v, d) => v.toFixed(d).replace(".", ",");
  const g = estado.lote.geometry, polis = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const linhas = [`ADA – ${$("empreendimento").value.trim() || "empreendimento"}`,
    `Sistema: SIRGAS 2000 / UTM zona ${zona}${sul ? "S" : "N"} (EPSG:${epsg}); geográficas em graus decimais`,
    `Área: ${textoArea(estado.lote)}; perímetro: ${fmtN(turf.length(turf.polygonToLine(estado.lote), { units: "meters" }), 1)} m`, "",
    "vertice;parte;E (m);N (m);longitude;latitude;distancia ao proximo (m)"];
  let i = 0;
  polis.forEach((poli, parte) => {
    const anel = poli[0].slice(0, -1);
    anel.forEach((p, j) => {
      i++;
      const [E, N] = paraUTM(p[0], p[1], zona);
      const prox = anel[(j + 1) % anel.length];
      linhas.push([`V${i}`, parte + 1, n(E, 3), n(N, 3), n(p[0], 7), n(p[1], 7), n(turf.distance(turf.point(p), turf.point(prox), { units: "meters" }), 2)].join(";"));
    });
  });
  baixar(new Blob(["﻿" + linhas.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" }), nomeArquivo("csv").replace(".csv", "_ADA_vertices_UTM.csv"));
}

/* ── painel de personalização ─────────────────────────────────────────── */

let logoCache = null;
function imagemLogo() {
  if (!pers.logo) return Promise.resolve(null);
  if (!logoCache) logoCache = new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = pers.logo; });
  return logoCache;
}
const CORES_PERS = ["cabecalho", "faixa", "ponto", "ada", "aid", "aii"], CHECKS_PERS = ["grade", "norte", "escala", "situacao", "vertices", "referencias"];
function mostrarPers() {
  for (const k of CORES_PERS) $(`p-${k}`).value = pers[k];
  for (const k of CHECKS_PERS) $(`p-${k}`).checked = !!pers[k];
  $("p-simbolo").value = pers.simbolo;
  $("p-tamPonto").value = pers.tamPonto;
  $("p-logo-info").textContent = pers.logo ? "Logotipo carregado: aparece à direita do cabeçalho." : "Sem logotipo.";
  $("p-logo-remover").hidden = !pers.logo;
}
function salvarPers() {
  try { localStorage.setItem("geomapa_pers", JSON.stringify(pers)); }
  catch (e) { $("p-logo-info").textContent = "Não foi possível guardar o logotipo neste navegador (imagem grande demais); ele vale só nesta visita."; }
  Object.values(camadas).forEach((c) => c.changed());
  atualizarLegendaMapa();
}
function lerPers() {
  for (const k of CORES_PERS) pers[k] = $(`p-${k}`).value;
  for (const k of CHECKS_PERS) pers[k] = $(`p-${k}`).checked;
  pers.simbolo = $("p-simbolo").value;
  pers.tamPonto = Number($("p-tamPonto").value);
  salvarPers();
}
document.querySelector(".personalizar").addEventListener("input", (e) => { if (e.target.id !== "p-logo") lerPers(); });
document.querySelector(".personalizar").addEventListener("change", (e) => { if (e.target.id !== "p-logo") lerPers(); });
$("p-logo").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
  const im = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; }).catch(() => null);
  if (!im) { $("p-logo-info").textContent = "Não consegui ler essa imagem."; return; }
  const k = Math.min(1, 600 / Math.max(im.width, im.height));  // reduz para caber no navegador
  const cv = document.createElement("canvas");
  cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
  cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
  pers.logo = cv.toDataURL("image/png");
  logoCache = null;
  e.target.value = "";
  salvarPers(); mostrarPers();
});
$("p-logo-remover").addEventListener("click", () => { pers.logo = ""; logoCache = null; salvarPers(); mostrarPers(); });
$("p-padrao").addEventListener("click", () => { Object.assign(pers, PERS_PADRAO, { logo: pers.logo }); salvarPers(); mostrarPers(); });
$("btn-ada-utm").addEventListener("click", baixarUTMADA);
mostrarPers();

/* ── eventos ──────────────────────────────────────────────────────────── */

mapa.on("singleclick", (e) => {
  if (ada.draw || ada.modify || window.ferramentaAtiva) return;  // cliques do desenho/edição da ADA e das ferramentas de medir não movem o ponto
  const [lon, lat] = ol.proj.toLonLat(e.coordinate);
  definirPonto(lon, lat, "clique");
});
$("form-busca").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("busca").value.trim();
  if (q.length >= 3) buscarEndereco(q);
});
for (const id of ["lat", "lon"]) $(id).addEventListener("change", () => {
  const la = Number(String($("lat").value).replace(",", ".")), lo = Number(String($("lon").value).replace(",", "."));
  if ($("lat").value && $("lon").value) definirPonto(lo, la, "coordenadas");
});
$("arquivo").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try { await lerArquivo(f); }
  catch (err) { $("info-local").textContent = `Não foi possível ler o arquivo: ${err.message}.`; $("info-local").classList.add("erro"); }
  finally { e.target.value = ""; }   // permite abrir o mesmo arquivo de novo
});
const TITULOS = { localizacao: "Mapa de localização do empreendimento", influencia: "Áreas de influência do empreendimento",
                  municipio: "Situação do empreendimento no município" };
for (const [k, t] of Object.entries(TEMAS)) TITULOS[k] = t.titulo;
document.querySelectorAll("input[name=modelo]").forEach((r) => r.addEventListener("change", () => {
  const m = modelo();
  $("base").value = TEMAS[m]?.base || (m === "influencia" ? "satelite" : "osm");
  if (Object.values(TITULOS).includes($("titulo").value) || !$("titulo").value) $("titulo").value = TITULOS[m];
  aplicarBase();
  ativarTema(m);
  desenhar(true);
  agendarTema();
}));
mapa.on("moveend", () => { if (temaEstado.id && !exportando) agendarTema(); });
$("opacidade").addEventListener("input", () => {
  grupoTema.getLayers().forEach((l) => { if (l.getClassName() === "tema") l.setOpacity(Number($("opacidade").value) / 100); });
});
$("btn-clima").addEventListener("click", () => comBotao("btn-clima", "Gerando…", exportarClimograma));
$("tema-opcoes").addEventListener("change", () => { temaCamadas.forEach((l) => l.unset("bbox")); agendarTema(); });
for (const id of ["raio1", "raio2"]) $(id).addEventListener("change", () => desenhar(true));
$("mostrar-mun").addEventListener("change", () => desenhar(false));
$("base").addEventListener("change", aplicarBase);
for (const id of ["wbVersao", "wbTodas", "s2Ano", "nasaData", "rotulos", "comparar", "cmpVersao"]) $(id).addEventListener("change", aplicarBase);
$("cmpPos").addEventListener("input", () => mapa.render());
let tFoto = null;
mapa.on("moveend", () => { clearTimeout(tFoto); tFoto = setTimeout(() => { if (!exportando) atualizarFotoInfo(); }, 700); });
$("nasaData").value = (() => { const d = new Date(); d.setDate(d.getDate() - 2); return d.toISOString().slice(0, 10); })();
$("nasaData").max = $("nasaData").value;
function linkGoogle(qual) {
  const [lon, lat] = estado.ponto || ol.proj.toLonLat(mapa.getView().getCenter());
  return qual === "earth" ? `https://earth.google.com/web/@${lat.toFixed(6)},${lon.toFixed(6)},300a,1200d,35y,0h,0t,0r`
    : `https://www.google.com/maps/@${lat.toFixed(6)},${lon.toFixed(6)},600m/data=!3m1!1e3`;
}
$("gEarth").addEventListener("click", () => window.open(linkGoogle("earth"), "_blank", "noopener"));
$("gMaps").addEventListener("click", () => window.open(linkGoogle("maps"), "_blank", "noopener"));
$("rotulo").addEventListener("input", () => camadas.ponto.changed());
$("btn-png").addEventListener("click", () => comBotao("btn-png", "Gerando PNG…", exportarPNG));
$("btn-pdf").addEventListener("click", () => comBotao("btn-pdf", "Gerando PDF…", exportarPDF));
$("btn-qgis").addEventListener("click", () => comBotao("btn-qgis", "Montando o pacote…", exportarQGIS));
$("btn-ajuda").addEventListener("click", () => $("ajuda").showModal());
// filtro dos tipos de mapa (busca sem acento)
{
  const norm = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const caixaTipos = document.querySelector(".opcoes");
  const vazio = document.createElement("p");
  vazio.className = "vazio"; vazio.textContent = "Nenhum tipo de mapa com esse termo."; vazio.hidden = true;
  caixaTipos.appendChild(vazio);
  $("filtro-tipos").addEventListener("input", (e) => {
    const q = norm(e.target.value.trim());
    let grupo = null, visiveis = 0, noGrupo = 0;
    const fecharGrupo = () => { if (grupo) grupo.hidden = !!q && !noGrupo; };
    for (const el of caixaTipos.children) {
      if (el.classList.contains("grupo")) { fecharGrupo(); grupo = el; noGrupo = 0; continue; }
      if (el.tagName !== "LABEL") continue;
      const ok = !q || norm(el.textContent).includes(q) || el.querySelector("input").checked;
      el.hidden = !ok;
      if (ok) { noGrupo++; visiveis++; }
    }
    fecharGrupo();
    vazio.hidden = visiveis > 0;
  });
}

$("data").value = new Date().toLocaleDateString("pt-BR");
// vindo do Painel de condicionantes: ?empreendimento=…&cnpj=…&licenca=…
(() => {
  const u = new URLSearchParams(location.search);
  const emp = u.get("empreendimento");
  if (!emp) return;
  $("empreendimento").value = emp;
  $("rotulo").value = emp.replace(/\s*\(.*?\)\s*/g, " ").trim().split(/\s+/).slice(0, 3).join(" ");
  const sub = [u.get("licenca"), u.get("cnpj") ? `CNPJ ${u.get("cnpj")}` : ""].filter(Boolean).join(" · ");
  if (sub) $("subtitulo").value = `${emp} – ${sub}`;
  $("busca").placeholder = "Endereço da empresa (rua, nº, bairro, Arapiraca/AL)";
  $("busca").focus();
  $("info-local").textContent = "Dados da licença carregados do Painel. Agora marque o local: busque o endereço, digite as coordenadas, clique no mapa ou carregue o KML.";
})();
aplicarBase();
desenhar(false);
// ponto travado numa visita anterior (não vale quando o Painel abre o mapa de outra empresa)
(() => {
  if (new URLSearchParams(location.search).get("empreendimento")) return;
  let t = null;
  try { t = JSON.parse(localStorage.getItem(CHAVE_TRAVA) || "null"); } catch (e) { /* sem armazenamento */ }
  if (!t || !t.ponto) return;
  estado.lote = t.lote || null;
  estado.travado = true;
  definirPonto(t.ponto[0], t.ponto[1], "restaurar").then(() => {
    $("info-local").textContent = "Ponto travado da última visita restaurado. " + $("info-local").textContent;
  });
})();
malhaUFs().catch(() => {});
