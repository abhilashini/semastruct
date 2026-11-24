// Works both as a Vercel Node function and under the local dev server (server.js).
// Reports which provider keys are configured, never their values.
export default function handler(req, res) {
  const body = {
    ok: true,
    keys: {
      YT_DATA_KW: Boolean(process.env.YT_DATA_KW),
      OW_DATA_KW: Boolean(process.env.OW_DATA_KW),
    },
  };
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}
