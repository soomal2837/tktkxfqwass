/**
 * api/tiktok-video.js — Proxy para Research API do TikTok
 * Deploy: Vercel (funciona em /api/tiktok-video automaticamente)
 *
 * COM token (Research API oficial):
 *   Retorna vídeos com horas de atraso — dados quase em tempo real.
 *
 * SEM token:
 *   Usa Creative Center público como fallback (delay 7d+).
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const { keyword, start_date, end_date, max_count = 50 } = req.query;
  const authHeader = req.headers['authorization'] || '';

  try {
    if (authHeader) {
      // Research API oficial — dados frescos com token
      const fields = 'id,username,region_code,create_time,video_description,like_count,comment_count,share_count,view_count';
      const body = {
        query: {
          and: [
            { operation: 'IN', field_name: 'region_code', field_values: ['BR'] },
            ...(keyword ? [{ operation: 'EQ', field_name: 'keyword', field_values: [keyword] }] : []),
          ],
        },
        fields,
        start_date: start_date || fmtDate(7),
        end_date:   end_date   || fmtDate(0),
        max_count:  parseInt(max_count),
        cursor: 0,
      };

      const up = await fetch(
        `https://open.tiktokapis.com/v2/research/video/query/?fields=${encodeURIComponent(fields)}`,
        {
          method: 'POST',
          headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      );
      return res.status(200).json(await up.json());
    }

    // Fallback: Creative Center público
    const params = new URLSearchParams({
      region:  'BR',
      period:  7,
      limit:   parseInt(max_count),
      page:    1,
      sort_by: 'vv',
      ...(keyword && { keyword }),
    });

    const up = await fetch(`https://www.tiktok.com/api/ad/top-ads/pc/query/?${params}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        'Referer':    'https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en',
        'Accept':     'application/json',
      },
    });

    return res.status(200).json(await up.json());

  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
}

function fmtDate(daysAgo) {
  return new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0,10).replace(/-/g,'');
}
