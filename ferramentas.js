/* GeoMapa – visual de programa (faixa de opções como Word/Excel/QGIS/AutoCAD), barra de status,
   ferramentas de medir, coordenadas, GPS e animação do satélite em tempo real. Usa os controles que já existem na página. */
"use strict";
(() => {
  const el = (id) => document.getElementById(id);
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    ponto: '<path d="M12 21s-7-7.5-7-12a7 7 0 0 1 14 0c0 4.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    trava: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    lote: '<path d="M4 7l6-3 8 3 2 9-8 5-8-5z"/>',
    abrir: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z"/><path d="M3 10h18l-2 9H5z"/>',
    qgis: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12 4 7.5"/>',
    png: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 14h6M9 17h4"/>',
    loc: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    raio: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="9.5"/>',
    mun: '<path d="M4 6l5-2 6 3 5-2v13l-5 2-6-3-5 2z"/>',
    folha: '<path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15"/><path d="M5 19 13 11"/>',
    agua: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
    monte: '<path d="m3 20 6-11 4 6 3-4 5 9z"/>',
    decl: '<path d="M3 20h18L3 6z"/>',
    camadas: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    rocha: '<path d="m4 17 3-8 5-3 6 4 2 7z"/><path d="M7 9l5 3 6-2M12 12v6"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    chuva: '<path d="M7 15a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 18 8a3.5 3.5 0 0 1-.5 7z"/><path d="M8 18l-1 2M12 18l-1 2M16 18l-1 2"/>',
    termo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
    ar: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>',
    bioma: '<path d="M12 3 6 13h4l-3 5h10l-3-5h4z"/><path d="M12 18v3"/>',
    escudo: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
    estrela: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    serra: '<path d="M4 20 20 4M7 20l3-3M11 20l3-3M15 20l5-5"/><path d="M3 21h18"/>',
    fogo: '<path d="M12 21c-4 0-7-3-7-7 0-4 4-6 4-11 3 2 5 5 5 8 1-1 2-3 2-4 2 2 3 4 3 7 0 4-3 7-7 7z"/>',
    rota: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h7.5"/>',
    escola: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
    cerca: '<path d="M4 21V7l2-3 2 3v14M16 21V7l2-3 2 3v14M4 11h16M4 17h16"/>',
    torneira: '<path d="M4 9h9a3 3 0 0 1 3 3v2"/><path d="M8 9V5h4M16 17s-1.5 2-1.5 3a1.5 1.5 0 0 0 3 0c0-1-1.5-3-1.5-3z"/>',
    ruas: '<path d="M4 21 9 3M20 21 15 3M12 6v2M12 11v2M12 16v2"/>',
    sat: '<path d="m13 7 4-4 4 4-4 4zM3 17l4-4 4 4-4 4zM8.5 11.5l4 4M14 10l-4 4"/><path d="M17 15a4 4 0 0 1-2 2"/>',
    hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    s2: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
    globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    agora: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><circle cx="19" cy="5" r="2.5" fill="currentColor" stroke="none"/>',
    viirs: '<circle cx="12" cy="12" r="4"/><path d="M4 12a8 8 0 0 1 8-8M20 12a8 8 0 0 1-8 8"/>',
    cortina: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M9 10l-2 2 2 2M15 10l2 2-2 2"/>',
    texto: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    regua: '<path d="m3 17 14-14 4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
    area: '<path d="M4 18 6 6l9-2 5 8-5 8z"/><circle cx="4" cy="18" r="1.4"/><circle cx="6" cy="6" r="1.4"/><circle cx="15" cy="4" r="1.4"/>',
    mira: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5"/>',
    gps: '<path d="M3 11 21 3l-8 18-2-8z"/>',
    borracha: '<path d="m7 21-4-4 11-11 7 7-7 8z"/><path d="M14 21h7M9 11l7 7"/>',
    painel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    tela: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    zoom: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6M11 8v6"/>',
    ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.6 1.3c0 1.7-2.1 2.1-2.1 3.7M12 17.5v.01"/>',
    filme: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
    tabela: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
    copiar: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    poco: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 15h14l-2 6H7z"/>',
    onda: '<path d="M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M12 3v8M9 8l3 3 3-3"/>',
    desliza: '<path d="M3 20h18L9 6z"/><path d="M13 13l3 2M15 10l2 1"/>',
    alerta: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.01"/>',
    proibido: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
    caverna: '<path d="M3 20c0-9 4-15 9-15s9 6 9 15z"/><path d="M9 20c0-4 1.5-7 3-7s3 3 3 7"/>',
  };

  /* ── ações ligadas aos controles que já existem ── */
  const tema = (v) => () => { const r = document.querySelector(`input[name="modelo"][value="${v}"]`); if (r && !r.checked) r.click(); };   // click() já dispara o change
  const fundoB = (v) => () => { const s = el("base"); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); marcarAtivos(); };
  const clicar = (id) => () => el(id)?.click();
  const alternar = (id) => () => { const c = el(id); if (!c) return; c.checked = !c.checked; c.dispatchEvent(new Event("change", { bubbles: true })); marcarAtivos(); };

  const ABAS = [
    { id: "inicio", nome: "Início", grupos: [
      { nome: "Local", itens: [["Buscar endereço", "busca", () => { abrirPainel(); el("busca").focus(); el("busca").select(); }, "g"],
        ["Travar ponto", "trava", alternar("travar"), "", "travar"], ["Desenhar lote (ADA)", "lote", clicar("btn-ada")], ["Abrir KML / KMZ", "abrir", clicar("arquivo")]] },
      { nome: "Tipo de mapa", itens: [["Localização", "loc", tema("localizacao"), "", "m:localizacao"], ["Áreas de influência", "raio", tema("influencia"), "", "m:influencia"],
        ["Situação no município", "mun", tema("municipio"), "", "m:municipio"]] },
      { nome: "Exportar", itens: [["Mapa em PDF", "pdf", clicar("btn-pdf"), "g"], ["Imagem PNG", "png", clicar("btn-png")], ["Pacote QGIS", "qgis", clicar("btn-qgis")]] },
    ] },
    { id: "temas", nome: "Mapas temáticos", grupos: [
      { nome: "Meio físico", itens: [["Uso e cobertura do solo", "folha", tema("uso"), "", "m:uso"], ["Hidrografia", "agua", tema("hidrografia"), "", "m:hidrografia"],
        ["Hipsometria", "monte", tema("relevo"), "", "m:relevo"], ["Declividade", "decl", tema("declividade"), "", "m:declividade"],
        ["Solos", "camadas", tema("solos"), "", "m:solos"], ["Geologia", "rocha", tema("geologia"), "", "m:geologia"], ["Poços e fontes", "poco", tema("pocos"), "", "m:pocos"]] },
      { nome: "Riscos", itens: [["Suscetib. a inundação", "onda", tema("inundacao"), "", "m:inundacao"], ["Suscetib. a deslizamento", "desliza", tema("deslizamento"), "", "m:deslizamento"],
        ["Setores de risco geológico", "alerta", tema("risco"), "", "m:risco"]] },
      { nome: "Clima e ar", itens: [["Clima (Köppen)", "sol", tema("koppen"), "", "m:koppen"], ["Precipitação", "chuva", tema("precipitacao"), "", "m:precipitacao"],
        ["Temperatura", "termo", tema("temperatura"), "", "m:temperatura"], ["Qualidade do ar", "ar", tema("ar"), "", "m:ar"]] },
      { nome: "Meio biótico", itens: [["Biomas", "bioma", tema("biomas"), "", "m:biomas"], ["Áreas protegidas", "escudo", tema("protegidas"), "", "m:protegidas"],
        ["Áreas prioritárias", "estrela", tema("prioritarias"), "", "m:prioritarias"], ["Desmatamento (PRODES)", "serra", tema("prodes"), "", "m:prodes"],
        ["Focos de queimadas", "fogo", tema("queimadas"), "", "m:queimadas"]] },
      { nome: "Socioeconômico", itens: [["Acesso ao empreendimento", "rota", tema("acesso"), "", "m:acesso"], ["Entorno e receptores", "escola", tema("entorno"), "", "m:entorno"],
        ["Imóveis rurais (CAR)", "cerca", tema("car"), "", "m:car"], ["Áreas embargadas", "proibido", tema("embargos"), "", "m:embargos"], ["Água e esgoto", "torneira", tema("saneamento"), "", "m:saneamento"]] },
    ] },
    { id: "imagem", nome: "Imagem", grupos: [
      { nome: "Mapa de fundo", itens: [["Ruas", "ruas", fundoB("osm"), "", "b:osm"], ["Topográfico", "monte", fundoB("esri_topo"), "", "b:esri_topo"], ["Cinza", "mun", fundoB("claro"), "", "b:claro"]] },
      { nome: "Satélite", itens: [["Satélite atual", "sat", fundoB("satelite"), "g", "b:satelite"], ["Histórico por ano", "hist", fundoB("wayback"), "", "b:wayback"],
        ["Sentinel-2", "s2", fundoB("sentinel"), "", "b:sentinel"], ["NASA por dia", "globo", fundoB("nasa"), "", "b:nasa"]] },
      { nome: "Tempo real", itens: [["GOES agora", "agora", fundoB("goes"), "g", "b:goes"], ["Animar 3 h", "filme", () => { if (el("base").value !== "goes") fundoB("goes")(); animarGoes(); }],
        ["VIIRS de hoje", "viirs", () => { ajustarViirs(); fundoB("viirs")(); }, "", "b:viirs"]] },
      { nome: "Imagem", itens: [["Antes e depois", "cortina", () => { if (!["wayback", "sentinel", "satelite"].includes(el("base").value)) fundoB("wayback")(); alternar("comparar")(); }, "", "comparar"],
        ["Nomes", "texto", alternar("rotulos"), "", "rotulos"], ["Google Earth", "globo", clicar("gEarth")]] },
    ] },
    { id: "ferr", nome: "Ferramentas", grupos: [
      { nome: "Medir", itens: [["Distância", "regua", () => medir("LineString"), "g", "f:LineString"], ["Área", "area", () => medir("Polygon"), "g", "f:Polygon"],
        ["Limpar", "borracha", limparMedidas]] },
      { nome: "Coordenadas", itens: [["Coordenada", "mira", () => medir("coord"), "", "f:coord"], ["GPS", "gps", gps], ["Copiar centro", "copiar", copiarCentro]] },
      { nome: "Projeto", itens: [["Projeto QGIS", "qgis", clicar("projArq"), "g"], ["Limite municipal", "mun", alternar("mostrar-mun"), "", "mostrar-mun"]] },
    ] },
    { id: "exibir", nome: "Exibir", grupos: [
      { nome: "Janela", itens: [["Painel lateral", "painel", alternarPainel, "g", "painel"], ["Tela cheia", "tela", telaCheia]] },
      { nome: "Navegar", itens: [["Ir para o ponto", "zoom", irPonto], ["Ajuda", "ajuda", clicar("btn-ajuda")]] },
    ] },
  ];

  /* ── monta a faixa de opções ── */
  const topo = document.querySelector(".topo");
  const faixa = document.createElement("div");
  faixa.className = "faixa";
  faixa.setAttribute("role", "region"); faixa.setAttribute("aria-label", "Faixa de ferramentas");
  faixa.innerHTML = `<div class="faixa-abas" role="tablist" aria-label="Abas da faixa de ferramentas">${ABAS.map((a, i) => `<button role="tab" type="button" id="aba-${a.id}" data-aba="${a.id}" aria-controls="painel-${a.id}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}">${a.nome}</button>`).join("")}
      <span class="faixa-dica" id="faixaDica" aria-live="polite"></span></div>
    ${ABAS.map((a, i) => `<div class="faixa-painel" role="tabpanel" id="painel-${a.id}" aria-labelledby="aba-${a.id}" data-painel="${a.id}" ${i ? "hidden" : ""}>${a.grupos.map((g) => `<div class="fgrupo"><div class="fitens">${g.itens.map(([rot, ic, , tam, est], j) =>
      `<button type="button" class="fbtn ${tam === "g" ? "grande" : ""}" data-a="${a.id}" data-g="${a.grupos.indexOf(g)}" data-i="${j}" ${est ? `data-est="${est}" aria-pressed="false"` : ""}>${svg(I[ic])}<span>${rot}</span></button>`).join("")}</div>
      <div class="fnome">${g.nome}</div></div>`).join("")}</div>`).join("")}`;
  topo.after(faixa);
  faixa.addEventListener("click", (e) => {
    const t = e.target.closest("[data-aba]");
    if (t) { escolherAba(t); return; }
    const b = e.target.closest(".fbtn");
    if (!b) return;
    const a = ABAS.find((x) => x.id === b.dataset.a);
    a.grupos[+b.dataset.g].itens[+b.dataset.i][2]();
    setTimeout(marcarAtivos, 50);
  });
  document.body.classList.add("com-faixa");
  function escolherAba(t, focar) {
    faixa.querySelectorAll("[data-aba]").forEach((b) => { b.setAttribute("aria-selected", b === t); b.tabIndex = b === t ? 0 : -1; });
    faixa.querySelectorAll("[data-painel]").forEach((p) => { p.hidden = p.dataset.painel !== t.dataset.aba; });
    if (focar) t.focus();
    t.scrollIntoView({ inline: "center", block: "nearest" });
  }
  // teclado nas abas (padrão WAI-ARIA): setas, Home e End
  faixa.querySelector(".faixa-abas").addEventListener("keydown", (e) => {
    const abas = [...faixa.querySelectorAll("[data-aba]")], i = abas.indexOf(document.activeElement);
    if (i < 0) return;
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: abas.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault();
    escolherAba(abas[(n + abas.length) % abas.length], true);
  });

  function marcarAtivos() {
    const modelo = document.querySelector('input[name="modelo"]:checked')?.value, base = el("base").value;
    faixa.querySelectorAll("[data-est]").forEach((b) => {
      const [tipo, v] = b.dataset.est.includes(":") ? b.dataset.est.split(":") : ["c", b.dataset.est];
      const on = tipo === "m" ? modelo === v : tipo === "b" ? base === v : tipo === "f" ? modoMedir === v
        : v === "painel" ? !document.body.classList.contains("sem-painel") : !!el(v)?.checked;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
  }
  document.addEventListener("change", () => setTimeout(marcarAtivos, 30));

  /* ── painel lateral (propriedades) ── */
  function alternarPainel() { document.body.classList.toggle("sem-painel"); setTimeout(() => mapa.updateSize(), 220); }
  function abrirPainel() { if (document.body.classList.contains("sem-painel")) alternarPainel(); }
  function telaCheia() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
  function irPonto() {
    if (estado.ponto) mapa.getView().animate({ center: ol.proj.fromLonLat(estado.ponto), zoom: Math.max(mapa.getView().getZoom(), 15), duration: 500 });
    else aviso("Marque um ponto primeiro.");
  }

  /* ── barra de status (coordenadas, UTM, escala, fundo) ── */
  const barra = document.createElement("footer");
  barra.className = "barra-status";
  barra.innerHTML = `<span id="stCoord" title="Coordenada sob o cursor">Passe o mouse no mapa</span><span id="stUtm"></span>
    <span id="stEscala"></span><span id="stFundo"></span><span id="stMsg" role="status" aria-live="polite"></span>`;
  document.body.appendChild(barra);
  const gms = (v, pos, neg) => { const a = Math.abs(v), g = Math.floor(a), m = Math.floor((a - g) * 60), s = ((a - g) * 60 - m) * 60;
    return `${g}°${String(m).padStart(2, "0")}'${s.toFixed(1).padStart(4, "0")}"${v < 0 ? neg : pos}`; };
  function utm(lon, lat) {   // WGS 84 / UTM, fórmula de Snyder (precisão de centímetros)
    const z = Math.floor((lon + 180) / 6) + 1, l0 = ((z - 1) * 6 - 180 + 3) * Math.PI / 180;
    const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996;
    const ph = lat * Math.PI / 180, N = a / Math.sqrt(1 - e2 * Math.sin(ph) ** 2), T = Math.tan(ph) ** 2, C = ep2 * Math.cos(ph) ** 2;
    const A = Math.cos(ph) * (lon * Math.PI / 180 - l0);
    const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * ph - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * ph)
      + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * ph) - (35 * e2 ** 3 / 3072) * Math.sin(6 * ph));
    const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
    let Nn = k0 * (M + N * Math.tan(ph) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24 + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720));
    if (lat < 0) Nn += 10000000;
    return { z, h: lat < 0 ? "S" : "N", E, N: Nn };
  }
  window.utmSirgas = utm;
  const txtUtm = (lon, lat) => { const u = utm(lon, lat); return `UTM ${u.z}${u.h}  E ${u.E.toFixed(1)}  N ${u.N.toFixed(1)}`; };
  mapa.on("pointermove", (e) => {
    if (e.dragging) return;
    const [lon, lat] = ol.proj.toLonLat(e.coordinate);
    el("stCoord").textContent = `${lat.toFixed(6)}, ${lon.toFixed(6)}  (${gms(lat, "N", "S")} ${gms(lon, "L", "O")})`;
    el("stUtm").textContent = txtUtm(lon, lat);
  });
  function atualizarEscala() {
    const v = mapa.getView(), res = v.getResolution(), lat = ol.proj.toLonLat(v.getCenter())[1];
    const esc = res * Math.cos(lat * Math.PI / 180) / 0.00028;
    el("stEscala").textContent = `Escala ~1:${Math.round(esc).toLocaleString("pt-BR")} · zoom ${v.getZoom().toFixed(1)}`;
    el("stFundo").textContent = el("base").selectedOptions[0]?.textContent || "";
  }
  mapa.on("moveend", atualizarEscala);
  el("base").addEventListener("change", atualizarEscala);
  let tmAviso = null;
  // tipo: "carregando" (fica até a próxima), "erro" (vermelho, fica), "ok"/normal (some em 6 s)
  function aviso(t, tipo) {
    const m = el("stMsg"); m.textContent = t; m.dataset.tipo = tipo || "";
    clearTimeout(tmAviso);
    if (tipo !== "carregando" && tipo !== "erro") tmAviso = setTimeout(() => { m.textContent = ""; m.dataset.tipo = ""; }, 6000);
  }
  window.avisoStatus = aviso;

  /* ── medir distância e área, ler coordenada ── */
  let modoMedir = null, desenho = null;
  const fonteMed = new ol.source.Vector();
  const corMed = "#ff00aa";
  const camadaMed = new ol.layer.Vector({ source: fonteMed, zIndex: 50, style: (f) => {
    const g = f.getGeometry(), t = g.getType();
    const est = [new ol.style.Style({ stroke: new ol.style.Stroke({ color: corMed, width: 2.5, lineDash: [8, 5] }), fill: new ol.style.Fill({ color: "rgba(255,0,170,.12)" }),
      image: new ol.style.Circle({ radius: 5, fill: new ol.style.Fill({ color: corMed }), stroke: new ol.style.Stroke({ color: "#fff", width: 2 }) }) })];
    const rot = f.get("rotulo");
    if (rot) est.push(new ol.style.Style({ geometry: t === "Polygon" ? g.getInteriorPoint() : t === "LineString" ? new ol.geom.Point(g.getLastCoordinate()) : g,
      text: new ol.style.Text({ text: rot, font: "bold 12px Inter, Arial", offsetY: t === "Point" ? -18 : -12, fill: new ol.style.Fill({ color: "#fff" }),
        backgroundFill: new ol.style.Fill({ color: "rgba(40,10,40,.85)" }), padding: [3, 6, 3, 6] }) }));
    return est;
  } });
  mapa.addLayer(camadaMed);
  const fmtComp = (m) => (m >= 1000 ? `${(m / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} km` : `${m.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} m`);
  const fmtArea = (m2) => `${(m2 / 1e4).toLocaleString("pt-BR", { maximumFractionDigits: 4 })} ha (${Math.round(m2).toLocaleString("pt-BR")} m²)`;
  function rotular(f) {
    const g = f.getGeometry();
    if (g.getType() === "LineString") f.set("rotulo", fmtComp(ol.sphere.getLength(g)));
    else if (g.getType() === "Polygon") f.set("rotulo", `${fmtArea(ol.sphere.getArea(g))}\nperímetro ${fmtComp(ol.sphere.getLength(new ol.geom.LineString(g.getCoordinates()[0])))}`);
  }
  function medir(tipo) {
    if (desenho) { mapa.removeInteraction(desenho); desenho = null; }
    if (modoMedir === tipo) { modoMedir = null; window.ferramentaAtiva = false; marcarAtivos(); el("faixaDica").textContent = ""; return; }
    modoMedir = tipo; window.ferramentaAtiva = true;
    el("faixaDica").textContent = tipo === "coord" ? "Clique no mapa para ler a coordenada (Esc encerra)"
      : `Clique para marcar os vértices, duplo clique termina${tipo === "Polygon" ? " a área" : ""} (Esc encerra)`;
    if (tipo !== "coord") {
      desenho = new ol.interaction.Draw({ source: fonteMed, type: tipo, style: camadaMed.getStyle() });
      desenho.on("drawstart", (e) => e.feature.getGeometry().on("change", () => { rotular(e.feature); aviso(e.feature.get("rotulo").replace("\n", " · ")); }));
      desenho.on("drawend", (e) => { rotular(e.feature); setTimeout(() => aviso(`Medida: ${e.feature.get("rotulo").replace("\n", " · ")}`), 0); });
      mapa.addInteraction(desenho);
    }
    marcarAtivos();
  }
  mapa.on("singleclick", (e) => {
    if (modoMedir !== "coord") return;
    const [lon, lat] = ol.proj.toLonLat(e.coordinate);
    const t = `${lat.toFixed(6)}, ${lon.toFixed(6)}\n${txtUtm(lon, lat)}`;
    fonteMed.addFeature(new ol.Feature({ geometry: new ol.geom.Point(e.coordinate), rotulo: t }));
    navigator.clipboard?.writeText(t.replace("\n", "  |  ")).catch(() => {});
    aviso("Coordenada copiada: " + t.replace("\n", " · "));
  });
  function limparMedidas() { fonteMed.clear(); aviso("Medições apagadas"); }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modoMedir) { medir(modoMedir); return; }
    // atalhos de uma tecla: não reagem a Ctrl/Alt/Cmd/Shift (Ctrl+A, Ctrl+M…), tecla presa, campos e janelas abertas
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat || e.isComposing) return;
    if (e.target.closest("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open]")) return;
    if (e.key === "m" || e.key === "M") medir("LineString");
    if (e.key === "a" || e.key === "A") medir("Polygon");
  });

  /* ── GPS ── */
  function gps() {
    if (!navigator.geolocation) { aviso("Este navegador não tem localização."); return; }
    aviso("Procurando a sua localização…");
    navigator.geolocation.getCurrentPosition((p) => {
      const { longitude: lon, latitude: lat, accuracy } = p.coords;
      const xy = ol.proj.fromLonLat([lon, lat]);
      fonteMed.addFeature(new ol.Feature({ geometry: new ol.geom.Point(xy), rotulo: `Você está aqui (±${Math.round(accuracy)} m)` }));
      mapa.getView().animate({ center: xy, zoom: 17, duration: 600 });
      aviso(`Localização: ${lat.toFixed(6)}, ${lon.toFixed(6)} (±${Math.round(accuracy)} m). Clique no mapa para marcar o ponto do empreendimento.`);
    }, (err) => aviso("Não foi possível obter a localização: " + (err.code === 1 ? "permissão negada" : err.message)), { enableHighAccuracy: true, timeout: 20000 });
  }
  function copiarCentro() {
    const [lon, lat] = ol.proj.toLonLat(mapa.getView().getCenter());
    const t = `${lat.toFixed(6)}, ${lon.toFixed(6)}  |  ${txtUtm(lon, lat)}`;
    navigator.clipboard?.writeText(t).then(() => aviso("Copiado: " + t), () => aviso(t));
  }

  /* ── tempo real: GOES-19 e VIIRS ── */
  function ajustarViirs() {
    const ontem = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    el("nasaData").max = ontem;
    if (el("base").value !== "viirs") el("nasaData").value = ontem;
  }
  el("base").addEventListener("change", () => { if (el("base").value === "viirs") ajustarViirs(); if (el("base").value !== "goes") pararAnim(); }, true);
  // a NASA publica cada imagem com 30 a 90 min de atraso: procura a mais nova que já existe
  // a NASA não publica todos os horários (há falhas): pergunta a lista oficial de horários das últimas 6 h (DescribeDomains)
  let goesHoras = [];
  const offsetDe = (iso) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  async function acharGoes() {
    const c = new AbortController(), tm = setTimeout(() => c.abort(), 15000);
    try {
      const fim = new Date(), ini = new Date(fim - 6 * 36e5), f = (d) => d.toISOString().slice(0, 19) + "Z";
      const r = await fetch(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/GOES-East_ABI_GeoColor/default/GoogleMapsCompatible_Level7/all/${f(ini)}--${f(fim)}.xml`, { signal: c.signal });
      const dom = ((await r.text()).match(/<Domain>([^<]*)<\/Domain>/) || [])[1] || "";
      const horas = [];
      for (const trecho of dom.split(",")) {
        const [a, b] = trecho.split("/");
        if (!a) continue;
        for (let t = Date.parse(a), e = Date.parse(b || a); t <= e; t += 6e5) horas.push(new Date(t).toISOString().slice(0, 19) + "Z");
      }
      if (horas.length) { goesHoras = horas; goesOffset = offsetDe(horas[horas.length - 1]); return goesOffset; }
    } catch (e) { /* sem resposta: usa o atraso padrão */ } finally { clearTimeout(tm); }
    goesHoras = []; goesOffset = 60; return 60;
  }
  let goesBase = 60;
  async function atualizarGoes(msg) {
    goesBase = await acharGoes();
    if (el("base").value !== "goes" || animando) return;
    aplicarBase(); infoGoes(horaGoes()); if (msg) aviso(msg);
  }
  function infoGoes(h) { el("goesInfo").textContent = `Imagem das ${fmtHoraGoes(h)} (horário local). Atualiza sozinha a cada 10 minutos; serve para ver nuvens, fumaça e chuva forte.`; }
  el("goesAtual").addEventListener("click", () => { pararAnim(); atualizarGoes("Imagem GOES atualizada"); });
  setInterval(() => { if (el("base").value === "goes" && !animando) atualizarGoes(); }, 10 * 60000);
  el("base").addEventListener("change", () => { if (el("base").value === "goes") { infoGoes(horaGoes()); atualizarGoes(); } });
  let animando = null;
  function pararAnim() { if (animando) { clearInterval(animando); animando = null; goesOffset = goesBase; el("goesAnim").textContent = "▶ Animar últimas 3 h"; } }
  function animarGoes() {
    if (animando) { pararAnim(); aplicarBase(); return; }
    // quadros: os horários que existem nas últimas 3 h (lista da NASA); sem lista, passos de 10 min
    const quadros = goesHoras.length ? goesHoras.filter((h) => Date.now() - Date.parse(h) <= 3.2 * 36e5).map(offsetDe)
      : Array.from({ length: 19 }, (_, k) => goesBase + 180 - k * 10);
    let i = 0;
    el("goesAnim").textContent = "■ Parar animação";
    animando = setInterval(() => {
      goesOffset = quadros[i]; const b = fundo("goes");
      camadaBase.setSource(new ol.source.XYZ({ url: b.url, attributions: b.attr, crossOrigin: "anonymous", maxZoom: b.max, transition: 0 }));
      infoGoes(horaGoes()); aviso(`Animação GOES: ${fmtHoraGoes(horaGoes())}`);
      i = (i + 1) % quadros.length;
    }, 900);
  }
  el("goesAnim").addEventListener("click", animarGoes);
  // já descobre o último horário publicado ao abrir a página, para o GOES não começar num horário que a NASA pulou
  acharGoes().then((m) => { goesBase = m; });

  marcarAtivos(); atualizarEscala();
  setTimeout(() => mapa.updateSize(), 100);
})();

/* ── painel em seções recolhíveis (como "propriedades" de programa) ── */
(() => {
  document.body.classList.add("com-secoes");
  document.querySelectorAll(".painel .bloco:not(.acoes) > h2").forEach((h) => {
    h.tabIndex = 0; h.setAttribute("role", "button"); h.setAttribute("aria-expanded", "true");
    const alt = () => { const b = h.parentElement; b.classList.toggle("recolhido"); h.setAttribute("aria-expanded", String(!b.classList.contains("recolhido"))); };
    h.addEventListener("click", alt);
    h.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alt(); } });
  });
  // ao escolher um tema, abre e mostra as opções dele (sem rolar o painel inteiro)
  document.querySelectorAll('input[name="modelo"]').forEach((r) => r.addEventListener("change", () => setTimeout(() => {
    const bt = document.getElementById("bloco-tema"), b = bt?.closest(".bloco");
    if (!bt || bt.hidden || !b) return;
    b.classList.remove("recolhido"); b.querySelector(":scope > h2")?.setAttribute("aria-expanded", "true");
    bt.scrollIntoView({ block: "nearest" });
  }, 60)));
})();
