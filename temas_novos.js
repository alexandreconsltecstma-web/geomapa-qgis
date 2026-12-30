/* GeoMapa – temas novos: focos de queimadas (INPE, quase tempo real) e desmatamento (PRODES/INPE).
   Carregado depois de temas.js e antes de app.js. */
"use strict";

/* ── focos de queimadas ─────────────────────────────────────────────── */
const FOCOS_URL = "https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/diario/Brasil/focos_diario_br_";
const FOCO_CLASSES = [
  { classe: "foco_24h", rotulo: "Foco de calor nas últimas 24 h", tipo: "bola", fill: "#d7191c", stroke: "#7a0000" },
  { classe: "foco_48h", rotulo: "Foco de calor entre 24 e 48 h", tipo: "bola", fill: "#fd8d3c", stroke: "#a63603" },
  { classe: "foco_7d", rotulo: "Foco de calor de 2 a 7 dias atrás", tipo: "bola", fill: "#fecc5c", stroke: "#8c6d00" },
];
const focosCache = {};   // dia (AAAAMMDD) → Promise de linhas
function diaInpe(d) { return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`; }
function focosDoDia(dia, hoje) {
  // o arquivo do dia de hoje cresce ao longo do dia: guarda por 10 min
  const k = hoje ? `${dia}|${Math.floor(Date.now() / 6e5)}` : dia;
  return (focosCache[k] ||= (async () => {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 60000);
    try {
      const r = await fetch(`${FOCOS_URL}${dia}.csv${hoje ? `?t=${Math.floor(Date.now() / 6e5)}` : ""}`, { signal: ctl.signal });
      if (r.status === 404) return [];
      if (!r.ok) throw new Error(`INPE ${r.status}`);
      const linhas = (await r.text()).trim().split(/\r?\n/);
      const cab = linhas.shift().split(",");
      const ix = (n) => cab.indexOf(n);
      const [iLat, iLon, iHora, iSat, iMun, iUf, iBio, iRisco, iDias, iFrp] =
        ["lat", "lon", "data_hora_gmt", "satelite", "municipio", "estado", "bioma", "risco_fogo", "numero_dias_sem_chuva", "frp"].map(ix);
      return linhas.map((l) => {
        const c = l.split(",");
        return { lat: +c[iLat], lon: +c[iLon], hora: c[iHora], sat: c[iSat], mun: c[iMun], uf: c[iUf], bioma: c[iBio],
                 risco: c[iRisco], seca: c[iDias], frp: c[iFrp] };
      }).filter((f) => isFinite(f.lat) && isFinite(f.lon));
    } catch (e) { delete focosCache[k]; throw e; } finally { clearTimeout(tm); }
  })());
}
const horaBR = (gmt) => new Date(gmt.replace(" ", "T") + "Z").toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

TEMAS.queimadas = {
  nome: "Focos de queimadas (tempo real)", titulo: "Focos de calor (queimadas) na região do empreendimento",
  base: "satelite", escala: 25000, raio: true, dinamico: true, vetorial: true, opacidade: 1,
  fonte: "INPE – Programa Queimadas (BDQueimadas), focos de calor de todos os satélites, atualizado ao longo do dia",
  opcoes: `<label>Período<select id="opFocos"><option value="2" selected>Últimas 48 horas</option><option value="7">Últimos 7 dias</option></select></label>
    <p class="dica">Foco de calor é a detecção de fogo pelo satélite (pixel de ~375 m a 4 km). Confirme no local.</p>`,
  camadas() { return [new ol.layer.Vector({ className: "tema", source: new ol.source.Vector(), style: estiloClasses(FOCO_CLASSES) })]; },
  async atualizar(camadas) {
    const dias = Number(document.getElementById("opFocos")?.value || 2);
    const bb = vistaBBox(0.15), agora = Date.now();
    const lista = [];
    for (let i = 0; i <= dias; i++) lista.push(diaInpe(new Date(agora - i * 864e5)));
    const todos = (await Promise.all(lista.map((d, i) => focosDoDia(d, i === 0).catch(() => [])))).flat();
    const feats = [];
    for (const f of todos) {
      if (f.lon < bb[0] || f.lon > bb[2] || f.lat < bb[1] || f.lat > bb[3]) continue;
      const h = (agora - Date.parse(f.hora.replace(" ", "T") + "Z")) / 36e5;
      if (h > dias * 24 + 1) continue;
      const classe = h <= 24 ? "foco_24h" : h <= 48 ? "foco_48h" : "foco_7d";
      feats.push(turf.point([f.lon, f.lat], { classe, data_hora: horaBR(f.hora), horas: Math.round(h), satelite: f.sat, municipio: f.mun,
        uf: f.uf, bioma: f.bioma, dias_sem_chuva: f.seca, risco_fogo: f.risco, frp: f.frp }));
    }
    feats.sort((a, b) => b.properties.horas - a.properties.horas);   // mais recentes por cima
    const src = camadas[0].getSource();
    src.clear(); src.addFeatures(feats.map((f) => fmtGeo.readFeature(f)));
    temaEstado.vetor = vetorQGIS(FOCO_CLASSES, feats);
    temaEstado.aviso = todos.length ? "" : "O INPE não respondeu agora; tente de novo em instantes.";
  },
  async legenda(camadas) {
    const l = legendaClasses(FOCO_CLASSES, camadas[0]);
    return l.length ? l : [{ tipo: "bola", fill: "#d7191c", stroke: "#7a0000", rotulo: "Nenhum foco de calor no enquadramento" }];
  },
  async info(p, camadas) {
    const fs = camadas[0].getSource().getFeatures().map((f) => ({ ...f.getProperties(), xy: ol.proj.toLonLat(f.getGeometry().getCoordinates()) }));
    const l = [["Focos no enquadramento", fmtN(fs.length)]];
    if (!fs.length) return l;
    const ref = estado.lote || turf.point(p);
    const dist = (f) => estado.lote ? turf.pointToPolygonDistance(turf.point(f.xy), estado.lote, { units: "kilometers" }) : turf.distance(turf.point(f.xy), ref);
    const perto = fs.map((f) => ({ ...f, d: Math.max(0, dist(f)) })).sort((a, b) => a.d - b.d)[0];
    l.push(["Foco mais próximo", `${fmtN(perto.d, 1)} km – ${perto.data_hora} (${perto.satelite})`]);
    l.push(["Em até 1 km / 5 km", `${fs.filter((f) => dist(f) <= 1).length} / ${fs.filter((f) => dist(f) <= 5).length}`]);
    const ult = fs.reduce((a, b) => (a.horas < b.horas ? a : b));
    l.push(["Foco mais recente", `${ult.data_hora} em ${ult.municipio || "—"}`]);
    if (perto.dias_sem_chuva) l.push(["Dias sem chuva (no foco mais próximo)", perto.dias_sem_chuva]);
    return l;
  },
};

/* ── desmatamento PRODES ────────────────────────────────────────────── */
const PRODES_WMS = "https://terrabrasilis.dpi.inpe.br/geoserver/ows";
const PRODES_LEG = [
  { fill: "#308703", rotulo: "Vegetação nativa (remanescente)" },
  { fill: "#FFFF00", rotulo: "Desmatamento acumulado até 2007" },
  { fill: "#FFC84B", rotulo: "Desmatamento de 2008 a 2020" },
  { fill: "#FFD700", rotulo: "Desmatamento de 2021 a 2025" },
  { fill: "#F0783C", rotulo: "Resíduo (desmatamento detectado depois)" },
  { fill: "#0513B1", rotulo: "Hidrografia" },
];
function classeProdes(v) {
  if (v === 100) return "vegetação nativa (sem desmatamento mapeado)";
  if (v === 91) return "hidrografia";
  if (v >= 50 && v <= 75) return `resíduo de desmatamento detectado em ${2000 + v - 40}`;
  if (v === 0) return "desmatamento acumulado até 2000";
  if (v > 0 && v < 40) return `desmatamento detectado em ${2000 + v}`;
  return "fora da área mapeada (não floresta / sem dado)";
}
TEMAS.prodes = {
  nome: "Desmatamento (PRODES)", titulo: "Desmatamento e vegetação nativa na região do empreendimento",
  base: "satelite", escala: 6000, opacidade: 0.7,
  fonte: "INPE – PRODES (TerraBrasilis), desmatamento anual de todos os biomas, mapeado a partir do Landsat (30 m)",
  camadas() {
    return [new ol.layer.Image({ className: "tema", source: new ol.source.ImageWMS({ url: PRODES_WMS, crossOrigin: "anonymous", ratio: 1,
      params: { LAYERS: "prodes-brasil-nb:prodes_brasil", FORMAT: "image/png", TRANSPARENT: true, VERSION: "1.3.0" } }) })];
  },
  async legenda() { return PRODES_LEG.map((c) => ({ tipo: "area", fill: c.fill, stroke: "#666", rotulo: c.rotulo })); },
  async info(p) {
    const [x, y] = ol.proj.fromLonLat(p), d = 200;
    const u = `${PRODES_WMS}?` + new URLSearchParams({ service: "WMS", version: "1.3.0", request: "GetFeatureInfo", layers: "prodes-brasil-nb:prodes_brasil",
      query_layers: "prodes-brasil-nb:prodes_brasil", crs: "EPSG:3857", bbox: [x - d, y - d, x + d, y + d].join(","), width: 101, height: 101, i: 50, j: 50,
      info_format: "application/json" });
    const r = await jsonTempo(u, 30000);
    const v = r.features?.[0]?.properties?.GRAY_INDEX;
    return v === undefined ? [] : [["PRODES no ponto", classeProdes(Number(v))]];
  },
};
