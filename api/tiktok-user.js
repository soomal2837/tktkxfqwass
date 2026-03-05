/**
 * api/tiktok-user.js — Proxy para User Info da Research API
 *
 * Retorna bio_url, follower_count e dados do perfil.
 * bio_url é o campo crítico — é o link que o anunciante coloca na bio
 * e para onde todo o tráfego do anúncio é direcionado.
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 's-maxage=300'); // cache 5min — perfis mudam pouco

  if (req.method === 'OPTIONS') return res.status(200).end();

  const { username } = req.query;
  const authHeader   = req.headers['authorization'] || '';

  if (!username) return res.status(400).json({ error: 'username required' });

  const fields = 'display_name,bio_description,bio_url,avatar_url,follower_count,following_count,likes_count,video_count,is_verified';

  try {
    if (authHeader) {
      const up = await fetch(
        `https://open.tiktokapis.com/v2/research/user/info/?fields=${encodeURIComponent(fields)}`,
        {
          method: 'POST',
          headers: { 'Authorization': authHeader, 'Content-Type': 'application/json' },
          body: JSON.stringify({ username }),
        }
      );
      return res.status(200).json(await up.json());
    }

    // Sem token: estrutura vazia — pipeline continua sem bio_url
    return res.status(200).json({ data: { user: {} } });

  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
}
