import crypto from "crypto";
import { createAuthUrl, createPkcePair } from "./oidcGoogle.js";

const GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

function getEnv(name, fallback) {
  const v = process.env[name];
  return v ?? fallback;
}

function jsonResponse(res, status, obj) {
  res.status(status);
  res.setHeader("Content-Type", "application/json");
  res.send(JSON.stringify(obj));
}

export function registerGoogleAuthRoutes(app) {
  const {
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    CORS_ORIGIN,
    GOOGLE_REDIRECT_URI
  } = {
    GOOGLE_CLIENT_ID: getEnv("GOOGLE_CLIENT_ID"),
    GOOGLE_CLIENT_SECRET: getEnv("GOOGLE_CLIENT_SECRET"),
    CORS_ORIGIN: getEnv("CORS_ORIGIN"),
    GOOGLE_REDIRECT_URI: getEnv(
      "GOOGLE_REDIRECT_URI",
      getEnv("OIDC_REDIRECT_URI", "http://localhost:8080/auth/google/callback")
    )
  };

  const scope = "openid email profile";

  // We use an in-memory store for the auth state + PKCE verifier.
  // For production, replace with Redis/session store.
  const stateStore = new Map();

  app.get("/auth/google/login", (req, res) => {
    if (!GOOGLE_CLIENT_ID) {
      return jsonResponse(res, 500, {
        error: "Missing GOOGLE_CLIENT_ID in environment"
      });
    }

    const { verifier, challenge } = createPkcePair();
    const state = crypto.randomBytes(16).toString("hex");

    stateStore.set(state, { verifier, createdAt: Date.now() });

    const url = createAuthUrl({
      authorizationEndpoint: GOOGLE_AUTHORIZATION_ENDPOINT,
      clientId: GOOGLE_CLIENT_ID,
      redirectUri: GOOGLE_REDIRECT_URI,
      scope,
      codeChallenge: challenge,
      state
    });

    res.redirect(url);
  });

  // Optional: register just starts the same Google login; Google handles account creation.
  app.get("/auth/google/register", (req, res) => {
    res.redirect("/auth/google/login?prompt=consent");
  });

  app.get("/auth/google/callback", async (req, res) => {
    try {
      const { code, state } = req.query;

      if (!code) {
        return jsonResponse(res, 400, { error: "Missing authorization code" });
      }
      if (!state) {
        return jsonResponse(res, 400, { error: "Missing state" });
      }

      const stored = stateStore.get(state);
      stateStore.delete(state);

      if (!stored) {
        return jsonResponse(res, 400, { error: "Invalid/expired state" });
      }

      const tokenParams = new URLSearchParams();
      tokenParams.set("client_id", GOOGLE_CLIENT_ID);
      if (GOOGLE_CLIENT_SECRET) {
        tokenParams.set("client_secret", GOOGLE_CLIENT_SECRET);
      }
      tokenParams.set("code", code);
      tokenParams.set("grant_type", "authorization_code");
      tokenParams.set("redirect_uri", GOOGLE_REDIRECT_URI);
      tokenParams.set("code_verifier", stored.verifier);

      const tokenResp = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenParams.toString()
      });

      if (!tokenResp.ok) {
        const text = await tokenResp.text().catch(() => "");
        return jsonResponse(res, 400, {
          error: "Token exchange failed",
          details: text
        });
      }

      const tokenJson = await tokenResp.json();

      // Use id_token if present, otherwise call userinfo.
      const accessToken = tokenJson.access_token;
      const idToken = tokenJson.id_token;

      let userinfo = null;

      if (accessToken) {
        const userResp = await fetch(GOOGLE_USERINFO_ENDPOINT, {
          headers: { Authorization: `Bearer ${accessToken}` }
        });

        if (userResp.ok) {
          userinfo = await userResp.json();
        }
      }

      const sub = userinfo?.sub || userinfo?.id || userinfo?.email || idToken;
      const socketToken = String(sub || "");

      if (!socketToken) {
        return jsonResponse(res, 400, {
          error: "Could not derive user identity from Google" 
        });
      }

      // Expose token to the checkbox page via a window global.
      // Checkbox page reads window.__socketToken.
      res.redirect(`/app?socketToken=${encodeURIComponent(socketToken)}`);
    } catch (e) {
      return jsonResponse(res, 500, { error: "Callback error" , details: String(e?.message || e)});
    }
  });

  // Simple app page that sets window.__socketToken then loads checkbox UI.
  app.get("/app", (req, res) => {
    const token = req.query.socketToken ? String(req.query.socketToken) : "";

    res.status(200);
    res.setHeader("Content-Type", "text/html");
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Realtime Checkbox Wall</title>
  <link rel="stylesheet" href="/style.css" />
</head>
<body>
  <script>
    window.__socketToken = ${JSON.stringify(token)};
  </script>

  <div class="container">
    <section class="hero">
      <h1>Realtime Checkbox Wall</h1>
      <p>Click. Sync. Watch every user update live in real time.</p>
    </section>

    <section class="grid-wrapper">
      <div class="topbar">
        <h2>Live Interactive Grid</h2>
        <div class="live-status">● LIVE</div>
      </div>

      <div id="grid" class="grid"></div>
      <div id="connStatus" class="live-status" style="margin-top:16px;display:inline-block;"> </div>
      <div id="syncStatus" class="live-status" style="margin-top:16px;display:inline-block;"> </div>
    </section>

    <div class="footer">Powered by WebSockets • Redis • Node.js</div>
  </div>

  <script src="https://cdn.socket.io/4.7.5/socket.io.min.js"></script>
  <script src="/app.js"></script>
</body>
</html>`);
  });
}


