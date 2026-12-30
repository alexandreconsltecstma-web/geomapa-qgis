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
    <p class="dica">Foco de calor é a detecção de calor pelo satélite (pixel de ~375 m a 4 km), não é incêndio confirmado. Confirme no local.</p>`,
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
    if (camadas !== temaCamadas) return; temaEstado.vetor = vetorQGIS(FOCO_CLASSES, feats);
    if (camadas !== temaCamadas) return; temaEstado.aviso = todos.length ? "" : "O INPE não respondeu agora; tente de novo em instantes.";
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

/* ── camadas WFS oficiais (SGB e ICMBio/INDE): poços, inundação, deslizamento, risco e embargos ── */
const SGB_WFS = "https://geoservicos.sgb.gov.br/geoserver/ows", INDE_WFS = "https://geoservicos.inde.gov.br/geoserver/ows";
async function wfsGeo(servidor, tipo, bb, max = 3000, campos) {
  const q = { service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: tipo, outputFormat: "application/json", srsName: "EPSG:4326",
    count: String(max), bbox: `${bb[1]},${bb[0]},${bb[3]},${bb[2]},urn:ogc:def:crs:EPSG::4326` };
  if (campos) q.propertyName = campos;
  const r = await jsonTempo(`${servidor}?` + new URLSearchParams(q), 50000);
  return (r.features || []).filter((f) => f.geometry);
}
const kmTxt = (d) => (d < 1 ? `${fmtN(Math.round(d * 100) * 10)} m` : `${fmtN(d, 1)} km`);
// distância (km) do ponto/lote até a feição; 0 quando encosta
function distRef(f) {
  const ref = estado.lote || (estado.ponto && turf.point(estado.ponto));
  if (!ref) return Infinity;
  try {
    if (turf.booleanIntersects(ref, f)) return 0;
    const g = f.geometry.type;
    if (g.includes("Point")) {
      const pts = turf.explode(f).features;
      return Math.min(...pts.map((p) => estado.lote ? turf.pointToPolygonDistance(p, estado.lote, { units: "kilometers" }) : turf.distance(p, ref)));
    }
    const linhas = turf.flatten(turf.polygonToLine(f)).features;
    const pontosRef = estado.lote ? turf.explode(estado.lote).features : [ref];
    return Math.min(...linhas.flatMap((l) => pontosRef.map((p) => turf.pointToLineDistance(p, l, { units: "kilometers" }))));
  } catch (e) { return Infinity; }
}
// fábrica de tema vetorial: busca no enquadramento, classifica e mostra o mais próximo
function temaWFS(cfg) {
  return {
    nome: cfg.nome, titulo: cfg.titulo, base: cfg.base || "satelite", escala: cfg.escala, raio: true, dinamico: true, vetorial: true, opacidade: cfg.opacidade ?? 1,
    fonte: cfg.fonte, opcoes: cfg.opcoes,
    camadas() { return [new ol.layer.Vector({ className: "tema", source: new ol.source.Vector(), style: estiloClasses(cfg.classes), opacity: cfg.opacidade ?? 1 })]; },
    async atualizar(camadas) {
      const bb = vistaBBox(0.1);
      if (bb[2] - bb[0] > (cfg.largura || 0.6)) { camadas[0].getSource().clear(); camadas[0].unset("bbox"); if (camadas !== temaCamadas) return; temaEstado.vetor = null;
        if (camadas !== temaCamadas) return; temaEstado.aviso = `Aproxime o mapa (até uns ${Math.round((cfg.largura || 0.6) * 100)} km de largura) para carregar ${cfg.oque}.`; return; }
      const chave = `${estado.ponto}|${estado.lote ? turf.area(estado.lote) : 0}`;
      if (camadas[0].get("bbox") && contem(camadas[0].get("bbox"), bb) && camadas[0].get("chave") === chave) return;
      let brutos;
      try { brutos = await wfsGeo(cfg.servidor, cfg.camada, bb, cfg.max || 3000, cfg.campos); }
      catch (e) { camadas[0].unset("bbox"); throw e; }
      if (camadas !== temaCamadas) return;
      const feats = [];
      for (const f of brutos) {
        const props = cfg.props(f.properties || {});
        if (!props) continue;
        props.dist_km = Math.round(distRef(f) * 1000) / 1000;
        feats.push(turf.feature(f.geometry, props));
      }
      const ordem = cfg.classes.map((c) => c.classe);
      feats.sort((a, b) => ordem.indexOf(b.properties.classe) - ordem.indexOf(a.properties.classe));   // mais importantes por cima
      const src = camadas[0].getSource();
      src.clear(); src.addFeatures(feats.map((f) => fmtGeo.readFeature(f)));
      camadas[0].set("bbox", bb); camadas[0].set("chave", chave);
      if (camadas !== temaCamadas) return; temaEstado.vetor = feats.length ? vetorQGIS(cfg.classes, feats) : null;
      if (camadas !== temaCamadas) return; temaEstado.aviso = brutos.length >= (cfg.max || 3000) ? "Muitas feições neste enquadramento: aproxime o mapa para ver todas."
        : feats.length ? "" : cfg.vazio;
    },
    async legenda(camadas) {
      const l = legendaClasses(cfg.classes, camadas[0]);
      return l.length ? l : [{ ...cfg.classes[0], rotulo: cfg.vazio }];
    },
    async info(p, camadas) {
      const fs = camadas[0].getSource().getFeatures().map((f) => f.getProperties()).sort((a, b) => a.dist_km - b.dist_km);
      const l = [[cfg.contagem, fmtN(fs.length)]];
      if (fs.length && (estado.ponto || estado.lote)) l.push(...cfg.resumo(fs));
      return l;
    },
  };
}
const porClasse = (fs, CL) => CL.map((c) => [c.rotulo, fs.filter((f) => f.classe === c.classe).length]).filter((x) => x[1]).map((x) => `${x[1]} ${x[0].toLowerCase()}`).join(", ");
const ondeEsta = () => (estado.lote ? "Na ADA" : "No ponto");

// 1. poços e fontes (SIAGAS)
const POCO_CLASSES = [
  { classe: "poco_tubular", rotulo: "Poço tubular", tipo: "bola", fill: "#1f78b4", stroke: "#0b3c5d" },
  { classe: "poco_outro", rotulo: "Poço amazonas / ponteira / monitoramento", tipo: "bola", fill: "#a6cee3", stroke: "#1f78b4" },
  { classe: "fonte", rotulo: "Fonte natural (cadastro SIAGAS)", tipo: "marca", fill: "#33a02c", stroke: "#1b5e20" },
];
TEMAS.pocos = temaWFS({
  nome: "Poços e fontes (SIAGAS)", titulo: "Poços e fontes de água subterrânea no entorno do empreendimento", escala: 10000, largura: 0.6,
  servidor: SGB_WFS, camada: "hidrogeologia:siagas", oque: "os poços", max: 4000,
  fonte: "SGB/CPRM – SIAGAS, Sistema de Informações de Águas Subterrâneas (poços cadastrados)",
  classes: POCO_CLASSES, contagem: "Poços e fontes no enquadramento", vazio: "Nenhum poço cadastrado no SIAGAS neste enquadramento",
  props: (p) => {
    const n = p.natureza_ponto || "";
    return { classe: /fonte/i.test(n) ? "fonte" : /tubular/i.test(n) || !n ? "poco_tubular" : "poco_outro", nome: p.nome_ponto || "", natureza: n || "não informada",
      profundidade_m: p.profundidade_m ?? "", vazao_esp: p.vazao_especifica_m ?? "", uso: p.uso_agua || "", aquifero: p.aquifero || "", municipio: p.municipio || "",
      ficha: p.url || "" };
  },
  resumo: (fs) => {
    const l = [["Tipos", porClasse(fs, POCO_CLASSES)]], f = fs[0];
    l.push(["Poço mais próximo", `${kmTxt(f.dist_km)} – ${f.natureza}${f.nome ? ` "${f.nome}"` : ""}${f.profundidade_m ? `, ${fmtN(+f.profundidade_m)} m de profundidade` : ""}`]);
    l.push(["Em até 500 m / 1 km", `${fs.filter((x) => x.dist_km <= 0.5).length} / ${fs.filter((x) => x.dist_km <= 1).length}`]);
    if (f.aquifero) l.push(["Aquífero (poço mais próximo)", f.aquifero]);
    if (f.ficha) l.push(["Ficha do poço", f.ficha]);
    l.push(["Lembrete", "poço novo ou captação existente precisa de outorga de direito de uso (Lei 9.433/1997) no órgão gestor de recursos hídricos"]);
    return l;
  },
});

// 2 e 3. suscetibilidade a inundação e a deslizamento (cartas do SGB)
function temaSuscet(id, nome, processo, camada, cores, extra) {
  const CL = ["Baixa", "Média", "Alta"].map((c, i) => ({ classe: `${id}_${c}`, rotulo: `Suscetibilidade ${c.toLowerCase()} a ${processo}`, tipo: "area", fill: cores[i], stroke: cores[i].slice(0, 7) }));
  TEMAS[id] = temaWFS({
    nome, titulo: `Suscetibilidade a ${processo} na região do empreendimento`, escala: 12000, largura: 0.7, opacidade: 0.9,
    servidor: SGB_WFS, camada, oque: "as áreas suscetíveis", max: 3000,
    fonte: "SGB/CPRM – Cartas de suscetibilidade a movimentos gravitacionais de massa e inundações (1:25.000)",
    classes: CL, contagem: "Áreas suscetíveis no enquadramento", vazio: `Sem área mapeada de suscetibilidade a ${processo} aqui (o SGB mapeou só alguns municípios)`,
    opcoes: `<p class="dica">Mapeamento feito pelo SGB município a município: onde não há carta, o mapa fica vazio. Escala 1:25.000 – não substitui estudo local.</p>`,
    props: (p) => (p.classe ? { classe: `${id}_${p.classe}`, grau: p.classe, processo: p.processo || processo, municipio: p.municipio || "", ano: p.ano || "" } : null),
    resumo: (fs) => {
      const no = fs.filter((f) => f.dist_km === 0), ordem = { Alta: 3, "Média": 2, Baixa: 1 };
      const l = [[ondeEsta(), no.length ? `suscetibilidade ${no.sort((a, b) => ordem[b.grau] - ordem[a.grau])[0].grau.toLowerCase()}` : "fora das áreas mapeadas como suscetíveis"]];
      const alta = fs.filter((f) => f.grau === "Alta")[0];
      if (alta) l.push(["Área de suscetibilidade alta mais próxima", kmTxt(alta.dist_km)]);
      l.push(["Carta do SGB", `${fs[0].municipio || "—"}${fs[0].ano ? ` (${fs[0].ano})` : ""}`]);
      if (extra && no.some((f) => f.grau !== "Baixa")) l.push(["Atenção", extra]);
      return l;
    },
  });
}
temaSuscet("inundacao", "Suscetibilidade a inundação", "inundação", "gestao-territorial:suscet_inundacao", ["#c6dbefcc", "#6baed6cc", "#08519ccc"],
  "o local está em área suscetível a inundação: considerar no projeto de drenagem e no estudo de alternativas locacionais.");
temaSuscet("deslizamento", "Suscetibilidade a deslizamento", "deslizamento", "gestao-territorial:suscet_movimento_de_massa", ["#fee6cecc", "#fd8d3ccc", "#a63603cc"],
  "o local está em área suscetível a movimentos de massa: avaliar estabilidade de taludes e cortes.");

// 4. setores de risco geológico (áreas com moradias em risco)
const RISCO_CLASSES = [
  { classe: "risco_medio", rotulo: "Setor de risco médio", tipo: "area", fill: "rgba(255,213,79,.55)", stroke: "#b28704" },
  { classe: "risco_alto", rotulo: "Setor de risco alto", tipo: "area", fill: "rgba(245,124,0,.6)", stroke: "#a84300" },
  { classe: "risco_muito_alto", rotulo: "Setor de risco muito alto", tipo: "area", fill: "rgba(198,40,40,.65)", stroke: "#7f0000", larg: 2 },
];
TEMAS.risco = temaWFS({
  nome: "Setores de risco geológico", titulo: "Setores de risco geológico no entorno do empreendimento", escala: 10000, largura: 0.8,
  servidor: SGB_WFS, camada: "gestao-territorial:risco_geologico", oque: "os setores de risco", max: 2000,
  fonte: "SGB/CPRM – Setorização de áreas de risco geológico alto e muito alto (com moradias), por município",
  classes: RISCO_CLASSES, contagem: "Setores de risco no enquadramento", vazio: "Nenhum setor de risco geológico mapeado neste enquadramento",
  props: (p) => {
    const g = (p.grau_risco || "").toLowerCase();
    const tipos = [...new Set([p.tipolo_g1, p.tipolo_g2, p.tipolo_g3].map((x) => String(x || "").trim()).filter(Boolean))].join(", ");
    return { classe: g.includes("muito") ? "risco_muito_alto" : g.includes("alto") ? "risco_alto" : "risco_medio", grau: p.grau_risco || "", tipologia: tipos,
      local: p.local || "", municipio: p.municipio || "", data: (p.data_setor || "").slice(0, 10), pessoas: p.num_pess ?? "", setor: p.num_setor || "" };
  },
  resumo: (fs) => {
    const f = fs[0];
    return [[ondeEsta(), f.dist_km === 0 ? `dentro de setor de risco ${f.grau.toLowerCase()} (${f.tipologia})` : "fora dos setores de risco mapeados"],
      ["Setor mais próximo", `${kmTxt(f.dist_km)} – risco ${f.grau.toLowerCase()}, ${f.tipologia || "—"}${f.local ? `, ${f.local}` : ""} (${f.municipio})`],
      ["Tipos no enquadramento", [...new Set(fs.map((x) => x.tipologia).filter(Boolean))].slice(0, 5).join("; ") || "—"]];
  },
});

// 5. áreas embargadas pelo ICMBio (sem nome nem CPF/CNPJ do autuado)
const EMB_CLASSES = [{ classe: "embargo", rotulo: "Área embargada pelo ICMBio", tipo: "area", fill: "rgba(211,47,47,.35)", stroke: "#b71c1c", larg: 2 }];
TEMAS.embargos = temaWFS({
  nome: "Áreas embargadas (ICMBio)", titulo: "Áreas embargadas por infração ambiental no entorno do empreendimento", escala: 15000, largura: 1.2,
  servidor: INDE_WFS, camada: "ICMBio:embargos_icmbio", oque: "os embargos", max: 2000,
  campos: "the_geom,numero_ai,tipo_infra,nome_uc,municipio,uf,ano,area",
  fonte: "ICMBio – Termos de embargo em unidades de conservação federais e entorno, via INDE",
  opcoes: `<p class="dica">O mapa não substitui consulta nem certidão no órgão (Decreto 6.514/2008). Só embargos do ICMBio (UCs federais e zona de amortecimento). Os do IBAMA e do órgão estadual não estão abertos em mapa: consulte servicos.ibama.gov.br/ctf/publico/areasembargadas.</p>`,
  classes: EMB_CLASSES, contagem: "Embargos no enquadramento", vazio: "Nenhuma área embargada pelo ICMBio neste enquadramento",
  props: (p) => ({ classe: "embargo", auto: p.numero_ai || "", infracao: p.tipo_infra || "", uc: p.nome_uc || "", municipio: p.municipio || "", ano: p.ano || "", area: p.area || "" }),
  resumo: (fs) => {
    const f = fs[0];
    return [[ondeEsta(), f.dist_km === 0 ? `ÁREA EMBARGADA (auto ${f.auto}, ${f.ano})` : "fora das áreas embargadas pelo ICMBio"],
      ["Embargo mais próximo", `${kmTxt(f.dist_km)} – ${f.infracao || "infração ambiental"}${f.uc ? `, ${f.uc}` : ""} (${f.ano || "—"}${f.area ? `, ${f.area}` : ""})`]];
  },
});
