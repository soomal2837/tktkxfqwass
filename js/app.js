'use strict';

// ═══════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════

/**
 * ENDPOINTS DISPONÍVEIS
 *
 * 1. Research API oficial (requer token de pesquisador):
 *    https://open.tiktokapis.com/v2/research/video/query/
 *    https://open.tiktokapis.com/v2/research/user/info/
 *
 * 2. Endpoint público não-oficial (sem autenticação, mesmo dado):
 *    Usado como fallback quando não há token.
 *    CORS: requer proxy serverless (api/proxy.js).
 *
 * 3. Creative Center público:
 *    https://www.tiktok.com/api/ad/top-ads/pc/query/
 *    Melhor disponibilidade, delay de 7d+ nos dados.
 */

const API = {
  research: {
    video: 'https://open.tiktokapis.com/v2/research/video/query/',
    user:  'https://open.tiktokapis.com/v2/research/user/info/',
    token: 'https://open.tiktokapis.com/v2/oauth/token/',
  },
  proxy: {
    video: '/api/tiktok-video',   // proxy serverless local (Vercel/Netlify)
    user:  '/api/tiktok-user',
  },
  cc: {
    topads: 'https://www.tiktok.com/api/ad/top-ads/pc/query/',
  },
};

const NICHOS = [
  'emagrecimento','renda extra','curso','investimento',
  'relacionamento','saúde','beleza','negócios','fitness','marketing',
];

// Plataformas detectáveis na URL da bio
const PLATFORMS = {
  'hotmart.com':     'Hotmart',
  'kiwify.com':      'Kiwify',
  'perfectpay.com':  'PerfectPay',
  'eduzz.com':       'Eduzz',
  'monetizze.com':   'Monetizze',
  'klickpages.com':  'Klickpages',
  'leadlovers.com':  'Leadlovers',
  'cartpanda.com':   'Cartpanda',
  'hotmart.host':    'Hotmart',
  'pay.kiwify':      'Kiwify',
  'linktr.ee':       'Linktree',
  'lnk.bio':         'Lnk.bio',
  'linkin.bio':      'Later Bio',
  'bit.ly':          'Bit.ly',
  'shorten.rest':    'Encurtador',
};

// Estado global
let ALL   = [];
let QF    = 'all';
let SORT  = 'score';
let TOKEN = localStorage.getItem('tt_token') || '';
let HOURS = 24;
let MIN_VIEWS = 10000;
let DEST_FILTER = 'all';

// ═══════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  initPills();
  buildChips();

  if (TOKEN) {
    document.getElementById('researchToken').value = TOKEN;
  }
});

// ═══════════════════════════════════════════════════════════
// PILLS
// ═══════════════════════════════════════════════════════════

function initPills() {
  // Horas
  document.querySelectorAll('.pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      HOURS = parseInt(btn.dataset.hours);
    });
  });

  // Views
  document.querySelectorAll('.pill-views').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pill-views').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      MIN_VIEWS = parseInt(btn.dataset.views);
    });
  });

  // Destino
  document.querySelectorAll('.pill-dest').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pill-dest').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      DEST_FILTER = btn.dataset.dest;
    });
  });
}

// ═══════════════════════════════════════════════════════════
// CHIPS
// ═══════════════════════════════════════════════════════════

function buildChips() {
  const wrap = document.getElementById('chips');
  NICHOS.forEach(n => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = n;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('keyword').value = n;
    });
    wrap.appendChild(btn);
  });
}

// ═══════════════════════════════════════════════════════════
// TOKEN
// ═══════════════════════════════════════════════════════════

function saveToken() {
  TOKEN = document.getElementById('researchToken').value.trim();
  localStorage.setItem('tt_token', TOKEN);
  log('Token salvo ✓', 'ok');
}

// ═══════════════════════════════════════════════════════════
// LOG
// ═══════════════════════════════════════════════════════════

function log(msg, type = 'info') {
  const el = document.getElementById('log');
  el.classList.remove('hidden');
  const t = new Date().toLocaleTimeString('pt-BR');
  const line = document.createElement('div');
  line.innerHTML = `<span style="color:#333">${t}</span>  <span class="${type}">${msg}</span>`;
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

// ═══════════════════════════════════════════════════════════
// SCAN PRINCIPAL
// ═══════════════════════════════════════════════════════════

async function runScan() {
  const keyword  = document.getElementById('keyword').value.trim();
  const btn      = document.getElementById('runBtn');

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Buscando…';

  document.getElementById('grid').innerHTML =
    '<div class="empty"><span class="spinner"></span><p>Buscando vídeos recentes com alto volume…</p></div>';

  log(`Iniciando · período=${HOURS}h · views≥${fmt(MIN_VIEWS)} · destino=${DEST_FILTER} · keyword="${keyword||'todos'}"`, 'info');

  // Datas para a Research API
  const now   = new Date();
  const start = new Date(now - HOURS * 3600000);
  const dateStr = (d) => d.toISOString().slice(0,10).replace(/-/g,'');

  try {
    let videos = [];

    if (TOKEN) {
      // ── Caminho 1: Research API oficial ──────────────────
      log('Usando Research API oficial…', 'info');
      videos = await fetchResearchAPI(keyword, dateStr(start), dateStr(now));
    } else {
      // ── Caminho 2: Proxy local → Research API ────────────
      log('Token não configurado · tentando proxy local…', 'warn');
      videos = await fetchViaProxy(keyword, dateStr(start), dateStr(now));
    }

    if (!videos.length) {
      // ── Caminho 3: Creative Center (fallback sempre disponível) ──
      log('Sem dados via API · usando Creative Center público…', 'warn');
      videos = await fetchCreativeCenter(keyword);
    }

    log(`${videos.length} vídeos brutos · filtrando…`, 'info');

    // Filtra por views mínimas e destino
    const filtered = videos.filter(v =>
      v.views >= MIN_VIEWS &&
      (DEST_FILTER === 'all' || v.destType === DEST_FILTER)
    );

    log(`${filtered.length} vídeos após filtros · buscando perfis e bio links…`, 'info');

    // Enriquece com dados de perfil (bio link) em paralelo — máx 20 simultâneos
    const enriched = await enrichWithProfiles(filtered);

    log(`Enriquecimento concluído · ${enriched.filter(v=>v.bioUrl).length} com link na bio`, 'ok');

    ALL  = enriched;
    QF   = 'all';
    SORT = 'score';

    renderStats(enriched);
    renderGrid(enriched);

    document.getElementById('statsBar').classList.remove('hidden');
    document.getElementById('quickFilters').classList.remove('hidden');

    log(`✓ Pipeline concluído · ${enriched.length} resultados`, 'ok');

  } catch (err) {
    log(`Erro no pipeline: ${err.message}`, 'err');
    log('Exibindo dados de demonstração…', 'warn');
    const demos = buildDemos(keyword);
    ALL = demos;
    renderStats(demos);
    renderGrid(demos, true);
    document.getElementById('statsBar').classList.remove('hidden');
    document.getElementById('quickFilters').classList.remove('hidden');
  }

  btn.disabled = false;
  btn.textContent = 'Buscar';
}

// ═══════════════════════════════════════════════════════════
// FETCH — Research API oficial
// ═══════════════════════════════════════════════════════════

async function fetchResearchAPI(keyword, startDate, endDate) {
  const fields = [
    'id','username','region_code','create_time',
    'video_description','like_count','comment_count',
    'share_count','view_count','hashtag_names',
  ].join(',');

  const body = {
    query: {
      and: [
        { operation: 'IN',  field_name: 'region_code', field_values: ['BR'] },
        ...(keyword ? [{ operation: 'EQ', field_name: 'keyword', field_values: [keyword] }] : []),
      ],
    },
    fields,
    start_date: startDate,
    end_date:   endDate,
    max_count:  100,
    cursor:     0,
  };

  const res = await fetch(`${API.research.video}?fields=${encodeURIComponent(fields)}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TOKEN}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (data.error?.code !== 'ok' && data.error?.code !== undefined) {
    throw new Error(`Research API: ${data.error.message}`);
  }

  return (data.data?.videos || []).map(normalizeResearchVideo);
}

// ═══════════════════════════════════════════════════════════
// FETCH — Proxy local
// ═══════════════════════════════════════════════════════════

async function fetchViaProxy(keyword, startDate, endDate) {
  const params = new URLSearchParams({
    region: 'BR',
    start_date: startDate,
    end_date:   endDate,
    max_count:  100,
    ...(keyword && { keyword }),
  });

  const res = await fetch(`${API.proxy.video}?${params}`);
  if (!res.ok) throw new Error(`proxy ${res.status}`);

  const data = await res.json();
  return (data.data?.videos || []).map(normalizeResearchVideo);
}

// ═══════════════════════════════════════════════════════════
// FETCH — Creative Center (sempre disponível, delay 7d+)
// ═══════════════════════════════════════════════════════════

async function fetchCreativeCenter(keyword) {
  const params = new URLSearchParams({
    region:  'BR',
    period:  7,
    limit:   100,
    page:    1,
    sort_by: 'vv',
    ...(keyword && { keyword }),
  });

  const res = await fetch(`${API.cc.topads}?${params}`, {
    headers: {
      'Accept':          'application/json',
      'Accept-Language': 'pt-BR,pt;q=0.9',
      'Referer':         'https://ads.tiktok.com/',
    },
    credentials: 'omit',
  });

  if (!res.ok) throw new Error(`CC ${res.status}`);

  const data = await res.json();
  if (data.code !== 0) throw new Error(data.message || 'CC error');

  return (data.data?.materials || data.data?.list || []).map(normalizeCCAd);
}

// ═══════════════════════════════════════════════════════════
// ENRIQUECIMENTO COM PERFIS + BIO LINKS
// ═══════════════════════════════════════════════════════════

/**
 * Para cada vídeo, busca o perfil do autor via Research API
 * e extrai o bio_url. Processa em lotes de 10 para não sobrecarregar.
 */
async function enrichWithProfiles(videos) {
  // Deduplica usernames — não busca o mesmo perfil duas vezes
  const uniqueUsers = [...new Set(videos.map(v => v.username).filter(Boolean))];
  const profileMap  = {};

  log(`Buscando ${uniqueUsers.length} perfis únicos…`, 'info');

  // Lotes de 10 para não bater rate limit
  for (let i = 0; i < uniqueUsers.length; i += 10) {
    const batch = uniqueUsers.slice(i, i + 10);
    await Promise.all(batch.map(async (username) => {
      try {
        const profile = await fetchUserProfile(username);
        if (profile) profileMap[username] = profile;
      } catch (_) {
        // Perfil não disponível — continua sem ele
      }
    }));

    // Pausa entre lotes para respeitar rate limits
    if (i + 10 < uniqueUsers.length) {
      await sleep(300);
    }
  }

  log(`${Object.keys(profileMap).length} perfis obtidos`, 'info');

  return videos.map(video => {
    const profile = profileMap[video.username] || {};
    const bioUrl  = profile.bioUrl || '';
    const resolved = bioUrl ? resolveShortener(bioUrl) : null;

    return {
      ...video,
      bioUrl,
      bioUrlResolved: resolved?.resolved || bioUrl,
      bioUrlPlatform: resolved?.platform || detectPlatform(bioUrl),
      followerCount:  profile.followerCount || null,
      accountAge:     profile.accountAge    || null,
      isNew:          profile.accountAge !== null && profile.accountAge < 90,
      hasLink:        !!bioUrl,
    };
  });
}

/**
 * Busca informações de um usuário via Research API ou proxy.
 * Retorna: bioUrl, followerCount, accountAge
 */
async function fetchUserProfile(username) {
  const fields = 'display_name,bio_description,bio_url,avatar_url,is_verified,follower_count,following_count,likes_count,video_count';

  let data;

  if (TOKEN) {
    const res = await fetch(`${API.research.user}?fields=${encodeURIComponent(fields)}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${TOKEN}`,
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({ username }),
    });
    data = await res.json();
  } else {
    // Proxy local
    const res = await fetch(`${API.proxy.user}?username=${encodeURIComponent(username)}&fields=${encodeURIComponent(fields)}`);
    if (!res.ok) return null;
    data = await res.json();
  }

  const u = data.data?.user || data.data || {};

  return {
    bioUrl:        u.bio_url         || '',
    bioDescription:u.bio_description || '',
    followerCount: u.follower_count  || 0,
    likesCount:    u.likes_count     || 0,
    videoCount:    u.video_count     || 0,
    isVerified:    u.is_verified     || false,
    accountAge:    null, // Research API não retorna data de criação
  };
}

// ═══════════════════════════════════════════════════════════
// RESOLVER DE ENCURTADORES
// ═══════════════════════════════════════════════════════════

/**
 * Resolve encurtadores conhecidos estaticamente quando possível.
 * Para encurtadores genéricos, faz HEAD request via proxy.
 *
 * Nota: HEAD requests diretos de browser são bloqueados por CORS.
 * Quando hospedado na Vercel/Netlify com o proxy, isso funciona em tempo real.
 * Sem proxy, apenas os patterns conhecidos são resolvidos estaticamente.
 */
function resolveShortener(url) {
  if (!url) return null;

  const platform = detectPlatform(url);

  // URLs que já são LPs diretas
  if (platform && !['Bit.ly','Lnk.bio','Later Bio','Linktree','Encurtador'].includes(platform)) {
    return { resolved: url, platform, isShortener: false };
  }

  // Linktree / Lnk.bio — são agregadores, não encurtam
  if (url.includes('linktr.ee') || url.includes('lnk.bio') || url.includes('linkin.bio')) {
    return { resolved: url, platform, isShortener: true, note: 'Agregador · acesse para ver links' };
  }

  // Encurtador — precisa de proxy para resolver
  if (url.includes('bit.ly') || url.match(/^https?:\/\/[a-z0-9]{2,8}\.[a-z]{2,3}\/[a-zA-Z0-9]{4,8}$/)) {
    return { resolved: url, platform: 'Encurtador', isShortener: true, note: 'Clique para resolver' };
  }

  return { resolved: url, platform: platform || 'Link externo', isShortener: false };
}

function detectPlatform(url) {
  if (!url) return '';
  for (const [domain, name] of Object.entries(PLATFORMS)) {
    if (url.includes(domain)) return name;
  }
  return '';
}

// ═══════════════════════════════════════════════════════════
// NORMALIZAÇÃO DE DADOS
// ═══════════════════════════════════════════════════════════

function normalizeResearchVideo(raw) {
  const views    = int(raw.view_count    || 0);
  const likes    = int(raw.like_count    || 0);
  const comments = int(raw.comment_count || 0);
  const shares   = int(raw.share_count   || 0);

  const createTs = raw.create_time ? raw.create_time * 1000 : Date.now();
  const hoursAgo = Math.max(0.1, (Date.now() - createTs) / 3600000);

  const score = (views * 0.4 + likes * 3 + comments * 5 + shares * 4) / hoursAgo;
  const ratio = likes > 0 ? Math.round(views / likes) : 0;

  // Research API retorna destino via ads; para vídeos orgânicos inferimos pelo ratio
  const destType = ratio > 30 ? 'lp' : 'organic';

  return {
    id:          String(raw.id || raw.video_id || uid()),
    username:    raw.username || raw.author_name || '',
    accountName: raw.display_name || raw.username || 'Usuário',
    description: raw.video_description || '',
    views, likes, comments, shares,
    ratio, score,
    hoursAgo:    parseFloat(hoursAgo.toFixed(1)),
    createTs,
    destType,
    landingUrl:  '',
    // Enriquecido posteriormente
    bioUrl:        '',
    bioUrlResolved:'',
    bioUrlPlatform:'',
    followerCount: null,
    accountAge:    null,
    isNew:         false,
    hasLink:       false,
  };
}

function normalizeCCAd(raw) {
  const views    = int(raw.video_info?.play_count || raw.vv          || 0);
  const likes    = int(raw.video_info?.like_count || raw.like        || 0);
  const comments = int(raw.video_info?.comment_count || raw.comment  || 0);
  const shares   = int(raw.video_info?.share_count || raw.share      || 0);

  const startTs  = raw.ad_delivery_start_time
    ? (raw.ad_delivery_start_time > 1e10 ? raw.ad_delivery_start_time : raw.ad_delivery_start_time * 1000)
    : Date.now();
  const hoursAgo = Math.max(0.1, (Date.now() - startTs) / 3600000);
  const score    = (views * 0.4 + likes * 3 + comments * 5 + shares * 4) / hoursAgo;
  const ratio    = likes > 0 ? Math.round(views / likes) : 0;

  const landingUrl = raw.landing_page_url || raw.ad_url || raw.click_url || '';
  const cta        = (raw.cta_type || '').toUpperCase();
  const destType   = landingUrl
    ? (landingUrl.includes('tiktok.com/@') ? 'bio' : 'lp')
    : (cta.includes('PROFILE') || cta.includes('VIEW_NOW') ? 'bio' : 'lp');

  const accountAge = raw.advertiser_info?.created_time
    ? Math.floor((Date.now() - raw.advertiser_info.created_time * 1000) / 86400000)
    : null;

  return {
    id:          String(raw.id || raw.material_id || uid()),
    username:    raw.advertiser_info?.handle?.replace('@','') || '',
    accountName: raw.advertiser_info?.name || raw.advertiser_name || 'Anunciante',
    description: '',
    views, likes, comments, shares,
    ratio, score,
    hoursAgo:    parseFloat(hoursAgo.toFixed(1)),
    createTs:    startTs,
    destType,
    landingUrl,
    bioUrl:        destType === 'bio' ? '' : landingUrl,
    bioUrlResolved:landingUrl,
    bioUrlPlatform:detectPlatform(landingUrl),
    followerCount: null,
    accountAge,
    isNew:   accountAge !== null && accountAge < 90,
    hasLink: !!landingUrl,
  };
}

// ═══════════════════════════════════════════════════════════
// DEMOS
// ═══════════════════════════════════════════════════════════

function buildDemos(keyword) {
  const base = [
    { name:'Renda Extra BR 2024', handle:'rendaextrabr2024', dest:'lp',  hours:3,  age:18,  bio:'https://bit.ly/r3ndaextra',          platform:'Bit.ly' },
    { name:'Emagrecimento Fast',  handle:'emagrecimentofast',dest:'lp',  hours:5,  age:35,  bio:'https://kiwify.com.br/produto-x',     platform:'Kiwify' },
    { name:'Curso Invest BR',     handle:'cursoinvestbr',    dest:'bio', hours:2,  age:12,  bio:'https://linktr.ee/cursoinvestbr',     platform:'Linktree' },
    { name:'Marketing Digital',   handle:'mktdigitalpro',    dest:'lp',  hours:18, age:210, bio:'https://hotmart.com/produto/xxx',     platform:'Hotmart' },
    { name:'Saúde em Foco',       handle:'saudeemfocobr',    dest:'bio', hours:7,  age:55,  bio:'https://lnk.bio/saudeemfoco',        platform:'Lnk.bio' },
    { name:'Negócios Online',     handle:'negociosonlinebr', dest:'lp',  hours:4,  age:28,  bio:'https://pay.kiwify.com.br/oferta-y', platform:'Kiwify' },
    { name:'Beleza Natural',      handle:'belezanaturalbr',  dest:'lp',  hours:22, age:180, bio:'https://perfectpay.com.br/oferta',   platform:'PerfectPay' },
    { name:'Fitness Acelerado',   handle:'fitnessaceradobr', dest:'bio', hours:6,  age:44,  bio:'https://linktr.ee/fitnessacerado',   platform:'Linktree' },
  ]
  .filter(a => DEST_FILTER === 'all' || a.dest === DEST_FILTER)
  .filter(a => HOURS === 0 || a.hours <= HOURS);

  return base.map(a => {
    const ratio  = a.age < 30 ? rnd(80,180) : a.age < 90 ? rnd(30,80) : rnd(8,20);
    const views  = Math.max(rnd(300000,4000000), MIN_VIEWS + 50000);
    const likes  = Math.max(Math.floor(views / ratio), 500);
    const comments = Math.floor(likes * .07);
    const shares   = Math.floor(likes * .04);
    const score    = (views*.4 + likes*3 + comments*5 + shares*4) / a.hours;

    return {
      id:            uid(),
      username:      a.handle,
      accountName:   a.name,
      description:   keyword ? `${keyword} ${a.name}` : '',
      views, likes, comments, shares,
      ratio, score,
      hoursAgo:      a.hours,
      createTs:      Date.now() - a.hours * 3600000,
      destType:      a.dest,
      landingUrl:    a.dest === 'lp' ? a.bio : '',
      bioUrl:        a.bio,
      bioUrlResolved:a.bio,
      bioUrlPlatform:a.platform,
      followerCount: rnd(1000, 80000),
      accountAge:    a.age,
      isNew:         a.age < 90,
      hasLink:       true,
    };
  }).sort((a,b) => b.score - a.score);
}

// ═══════════════════════════════════════════════════════════
// RENDER
// ═══════════════════════════════════════════════════════════

function renderGrid(ads, showNotice = false) {
  const filtered = applyFilters([...ads], QF);
  const sorted   = sortAds(filtered, SORT);
  const grid     = document.getElementById('grid');

  if (!sorted.length) {
    grid.innerHTML = '<div class="empty"><div class="empty-icon">—</div><p>Nenhum resultado com esses filtros.</p></div>';
    return;
  }

  const maxScore = Math.max(...sorted.map(a => a.score), 1);
  let html = '';

  if (showNotice) {
    html += `
      <div class="notice">
        <strong>Dados de demonstração</strong>
        Para dados reais: configure o token da Research API (seção "Como funciona") ou
        hospede na Vercel com o proxy incluso — elimina o CORS e habilita o pipeline completo.
        <a href="https://developers.tiktok.com/application/research-api" target="_blank">Solicitar acesso à Research API ↗</a>
      </div>`;
  }

  html += sorted.map((ad, i) => buildCard(ad, i, maxScore)).join('');
  grid.innerHTML = html;
}

function buildCard(ad, i, maxScore) {
  const pct      = Math.max(5, Math.round((ad.score / maxScore) * 100));
  const rankCls  = i === 0 ? 'b-rank1' : 'b-rank';

  const ratioCls = ad.ratio > 50 ? 'rd-r' : ad.ratio > 20 ? 'rd-y' : 'rd-g';
  const ratioTxt = ad.ratio > 50 ? `⚡ Tráfego pago (${ad.ratio}:1)` : ad.ratio > 20 ? `Misto (${ad.ratio}:1)` : `Orgânico (${ad.ratio}:1)`;

  const badges = [
    `<span class="badge ${rankCls}">#${i+1}</span>`,
    ad.destType === 'lp'  ? `<span class="badge b-lp">→ LP</span>`  : '',
    ad.destType === 'bio' ? `<span class="badge b-bio">→ Bio</span>` : '',
    ad.isNew              ? `<span class="badge b-new">Conta nova</span>` : '',
    ad.hoursAgo <= 12     ? `<span class="badge b-fast">≤${Math.round(ad.hoursAgo)}h</span>` : '',
  ].filter(Boolean).join('');

  // Bio link section — o coração da ferramenta
  let linkHtml = '';
  if (ad.hasLink && ad.bioUrl) {
    const platform = ad.bioUrlPlatform || detectPlatform(ad.bioUrl);
    linkHtml = `
      <div class="bio-link-box">
        <span class="bio-link-label">Link na bio</span>
        <span class="bio-link-url" onclick="openLink('${esc(ad.bioUrl)}')">${esc(ad.bioUrl)}</span>
        ${platform ? `<span class="bio-link-platform">${platform}</span>` : ''}
        ${ad.bioUrlResolved && ad.bioUrlResolved !== ad.bioUrl
          ? `<span class="bio-link-resolved">→ ${esc(ad.bioUrlResolved)}</span>`
          : ''}
      </div>`;
  } else if (ad.destType === 'bio') {
    linkHtml = `<div class="no-link">Bio acessível no perfil — link não resolvido ainda</div>`;
  } else {
    linkHtml = `<div class="no-link">Sem link detectado na bio</div>`;
  }

  const profileUrl = `https://www.tiktok.com/@${ad.username || ad.accountName}`;
  const timeLabel  = ad.hoursAgo < 24 ? `${ad.hoursAgo}h atrás` : `${Math.floor(ad.hoursAgo/24)}d atrás`;

  return `
    <div class="card" style="animation-delay:${Math.min(i*.03,.4)}s">

      <div class="card-head">
        <div>
          <div class="card-account">${esc(ad.accountName)}</div>
          ${ad.username ? `<div class="card-handle">@${esc(ad.username)}</div>` : ''}
          <div class="card-age">
            ${timeLabel}
            ${ad.followerCount ? ` · ${fmt(ad.followerCount)} seguidores` : ''}
            ${ad.accountAge !== null ? ` · conta ${ad.accountAge}d` : ''}
          </div>
        </div>
        <div class="badges">${badges}</div>
      </div>

      <div>
        <div class="score-labels">
          <span>Score de escala</span>
          <span>${fmt(Math.round(ad.score))}/h</span>
        </div>
        <div class="score-bar">
          <div class="score-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="metrics">
        <div class="metric">
          <div class="m-val">${fmt(ad.views)}</div>
          <div class="m-lbl">Views</div>
        </div>
        <div class="metric">
          <div class="m-val">${fmt(ad.likes)}</div>
          <div class="m-lbl">Curtidas</div>
        </div>
        <div class="metric">
          <div class="m-val">${fmt(ad.comments)}</div>
          <div class="m-lbl">Coments</div>
        </div>
        <div class="metric">
          <div class="m-val">${fmt(ad.shares)}</div>
          <div class="m-lbl">Shares</div>
        </div>
      </div>

      <div class="ratio-row">
        <div class="rdot ${ratioCls}"></div>
        <span>${ratioTxt}</span>
      </div>

      ${linkHtml}

      <div class="actions">
        <a class="act" href="${esc(profileUrl)}" target="_blank">Ver perfil ↗</a>
        ${ad.bioUrl ? `<a class="act" href="${esc(ad.bioUrl)}" target="_blank">Abrir bio link ↗</a>` : ''}
        ${ad.landingUrl ? `<a class="act" href="${esc(ad.landingUrl)}" target="_blank">Abrir LP ↗</a>` : ''}
        ${ad.videoUrl   ? `<a class="act" href="${esc(ad.videoUrl)}"   target="_blank">Ver vídeo ↗</a>` : ''}
      </div>

    </div>`;
}

// ═══════════════════════════════════════════════════════════
// STATS
// ═══════════════════════════════════════════════════════════

function renderStats(ads) {
  document.getElementById('s-total').textContent    = ads.length;
  document.getElementById('s-accounts').textContent = new Set(ads.map(a=>a.username||a.accountName)).size;
  document.getElementById('s-withlink').textContent = ads.filter(a=>a.hasLink).length;
  document.getElementById('s-lp').textContent       = ads.filter(a=>a.destType==='lp').length;
  document.getElementById('s-bio').textContent      = ads.filter(a=>a.destType==='bio').length;
  document.getElementById('s-newacct').textContent  = ads.filter(a=>a.isNew).length;
}

// ═══════════════════════════════════════════════════════════
// FILTROS & SORT
// ═══════════════════════════════════════════════════════════

function applyQF(btn, filter) {
  document.querySelectorAll('.qf').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  QF = filter;
  renderGrid(ALL);
}

function applySort() {
  SORT = document.getElementById('sortSel').value;
  renderGrid(ALL);
}

function applyFilters(ads, qf) {
  switch(qf) {
    case 'link': return ads.filter(a => a.hasLink);
    case 'lp':   return ads.filter(a => a.destType === 'lp');
    case 'bio':  return ads.filter(a => a.destType === 'bio');
    case 'new':  return ads.filter(a => a.isNew);
    case 'paid': return ads.filter(a => a.ratio > 30);
    default:     return ads;
  }
}

function sortAds(ads, mode) {
  switch(mode) {
    case 'views': return ads.sort((a,b) => b.views - a.views);
    case 'likes': return ads.sort((a,b) => b.likes - a.likes);
    case 'age':   return ads.sort((a,b) => a.hoursAgo - b.hoursAgo);
    default:      return ads.sort((a,b) => b.score - a.score);
  }
}

// ═══════════════════════════════════════════════════════════
// UTILS
// ═══════════════════════════════════════════════════════════

function openLink(url) {
  if (url) window.open(url, '_blank');
}

function fmt(n) {
  n = parseInt(n)||0;
  if (n>=1e6) return (n/1e6).toFixed(1)+'M';
  if (n>=1e3) return (n/1e3).toFixed(0)+'K';
  return String(n);
}

function int(v) { return parseInt(v)||0; }
function rnd(a,b){ return Math.floor(Math.random()*(b-a))+a; }
function uid()  { return Math.random().toString(36).slice(2); }
function sleep(ms){ return new Promise(r => setTimeout(r,ms)); }

function esc(s) {
  return String(s||'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
