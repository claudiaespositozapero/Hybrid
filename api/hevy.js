
module.exports = async function(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    return res.status(405).json({
      error: 'Metodo no permitido'
    });
  }

  const token = req.headers.authorization;

  if (!token || !/^Bearer \S+$/.test(token)) {
    return res.status(401).json({
      error: 'Inicia sesion'
    });
  }

  if (!process.env.HEVY_API_KEY ||
      !process.env.HEVY_OWNER_ID) {
    return res.status(503).json({
      error: 'Faltan variables de Vercel'
    });
  }

  try {
    const auth = await fetch(
      'https://uyotjcvccrzxbzugjkrk.supabase.co/auth/v1/user',
      {
        headers: {
          authorization: token,
          apikey: 'sb_publishable_a7v4UDe8KIaJHCLRMDA5-w_e-oXAR4T'
        }
      }
    );

    if (!auth.ok) {
      return res.status(401).json({
        error: 'Sesion no valida'
      });
    }

    const user = await auth.json();

    if (user.id !== process.env.HEVY_OWNER_ID.trim()) {
      return res.status(403).json({
        error: 'Acceso no autorizado'
      });
    }

    const kind = req.query.kind;

    if (!['routines', 'workouts'].includes(kind)) {
      return res.status(400).json({
        error: 'Consulta no valida'
      });
    }

    const page = Number(req.query.page || 1);

    if (!Number.isSafeInteger(page) ||
        page < 1 || page > 1000) {
      return res.status(400).json({
        error: 'Pagina no valida'
      });
    }

    const r = await fetch(
      `https://api.hevyapp.com/v1/${kind}?page=${page}&pageSize=10`,
      {
        headers: {
          'api-key': process.env.HEVY_API_KEY
        }
      }
    );

    if (!r.ok) {
      return res.status(502).json({
        error: `Hevy devolvio HTTP ${r.status}`
      });
    }

    return res.status(200).json(await r.json());

  } catch (e) {
    return res.status(502).json({
      error: 'No se pudo consultar Hevy'
    });
  }
};
