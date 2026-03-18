import crypto from 'crypto'
import { Meteor } from 'meteor/meteor'
import { Accounts } from 'meteor/accounts-base'
import { OAuth2Server } from 'meteor/leaonline:oauth2-server'

// Prevents XSS in server-rendered HTML templates.
function escapeHtml (str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
}

const oauth2server = new OAuth2Server({
    serverOptions: {
        addAcceptedScopesHeader: true,
        addAuthorizedScopesHeader: true,
        allowBearerTokensInQueryString: false,
        allowEmptyState: false,
        authorizationCodeLifetime: 300,
        accessTokenLifetime: 3600,
        refreshTokenLifetime: 1209600,
        allowExtendedTokenAttributes: false,
        requireClientAuthentication: true
    },
    model: {
        accessTokensCollectionName: 'oauth_access_tokens',
        refreshTokensCollectionName: 'oauth_refresh_tokens',
        clientsCollectionName: 'oauth_clients',
        authCodesCollectionName: 'oauth_auth_codes',
        debug: true
    },
    routes: {
        accessTokenUrl: '/oauth/token',
        authorizeUrl: '/oauth/authorize',
        errorUrl: '/oauth/error',
        fallbackUrl: '/oauth/*'
    }
})

// Serves the login form after the package's GET /oauth/authorize validation middleware.
// The package validates the OAuth params and calls next() — this handler runs immediately after.
oauth2server.app.get('/oauth/authorize', function (req, res, next) {
    const { client_id, redirect_uri, response_type, state, scope, error } = req.query

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Authorize</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border-radius: 8px; padding: 2rem; width: 100%; max-width: 380px; box-shadow: 0 4px 12px rgba(0,0,0,.1); }
    h1 { font-size: 1.25rem; color: #1e293b; margin-bottom: .5rem; }
    .subtitle { font-size: .875rem; color: #64748b; margin-bottom: 1.5rem; }
    label { display: block; font-size: .875rem; color: #374151; margin-bottom: .25rem; }
    input { width: 100%; border: 1px solid #d1d5db; border-radius: 6px; padding: .5rem .75rem; font-size: 1rem; margin-bottom: 1rem; outline: none; transition: border-color .15s; }
    input:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.15); }
    button { width: 100%; background: #2563eb; color: #fff; border: none; border-radius: 6px; padding: .65rem; font-size: 1rem; cursor: pointer; font-weight: 500; }
    button:hover { background: #1d4ed8; }
    button:disabled { background: #93c5fd; cursor: not-allowed; }
    .alert { border-radius: 6px; padding: .5rem .75rem; font-size: .875rem; margin-bottom: 1rem; }
    .alert-error { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Sign in to authorize</h1>
    <p class="subtitle"><strong>Grafana</strong> is requesting access to your account</p>
    ${error ? `<div class="alert alert-error">${escapeHtml(error)}</div>` : ''}
    <label for="username">Username or email</label>
    <input type="text" id="username" autocomplete="username" autofocus>
    <label for="password">Password</label>
    <input type="password" id="password" autocomplete="current-password">
    <div id="error-msg" class="alert alert-error" style="display:none"></div>
    <button id="submit-btn">Sign in &amp; Authorize</button>
  </div>
  <script>
    const CLIENT_ID = ${JSON.stringify(client_id || '')};
    const REDIRECT_URI = ${JSON.stringify(redirect_uri || '')};
    const RESPONSE_TYPE = ${JSON.stringify(response_type || '')};
    const STATE = ${JSON.stringify(state || '')};
    const SCOPE = ${JSON.stringify(scope || '')};

    const btn = document.getElementById('submit-btn');
    const errorEl = document.getElementById('error-msg');

    function showError(msg) {
      errorEl.textContent = msg;
      errorEl.style.display = 'block';
      btn.disabled = false;
    }

    btn.addEventListener('click', async () => {
      const username = document.getElementById('username').value.trim();
      const password = document.getElementById('password').value;
      errorEl.style.display = 'none';

      if (!username || !password) {
        showError('Username and password are required.');
        return;
      }

      btn.disabled = true;

      try {
        // Step 1: authenticate and obtain a Meteor login token
        const res = await fetch('/meteor-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ username, password }).toString()
        });
        const data = await res.json();

        if (!res.ok) {
          showError(data.error || 'Login failed. Check your credentials.');
          return;
        }

        // Step 2: submit the authorization form with the login token
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = '/oauth/authorize';
        const fields = {
          token: data.token,
          client_id: CLIENT_ID,
          redirect_uri: REDIRECT_URI,
          response_type: RESPONSE_TYPE,
          state: STATE,
          scope: SCOPE,
          allowed: 'true'
        };
        for (const [name, value] of Object.entries(fields)) {
          const el = document.createElement('input');
          el.type = 'hidden';
          el.name = name;
          el.value = value;
          form.appendChild(el);
        }
        document.body.appendChild(form);
        form.submit();
      } catch (err) {
        showError('Network error. Please try again.');
      }
    });
  </script>
</body>
</html>`

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(html)
})

// Validates credentials and returns a short-lived Meteor login token.
// Called by the login form via fetch before submitting to /oauth/authorize.
oauth2server.app.post('/meteor-login', function (req, res, next) {
    const { username, password } = req.body

    if (!username || !password) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Username and password are required.' }))
        return
    }

    const selector = username.includes('@')
        ? { 'emails.address': username }
        : { username }

    const user = Meteor.users.findOne(selector)
    if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid credentials.' }))
        return
    }

    const digest = crypto.createHash('sha256').update(password).digest('hex')
    const result = Accounts._checkPassword(user, { digest, algorithm: 'sha-256' })

    if (result.error) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid credentials.' }))
        return
    }

    const stampedToken = Accounts._generateStampedLoginToken()
    Accounts._insertHashedLoginToken(user._id, Accounts._hashStampedToken(stampedToken))

    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ token: stampedToken.token }))
})

// Returns the authenticated user's profile data.
// Grafana calls this endpoint with a Bearer token to retrieve user info after login.
oauth2server.authenticatedRoute().get('/oauth/ident', function (req, res, next) {
    const user = Meteor.users.findOne(req.data.user.id)

    res.writeHead(200, { 'Content-Type': 'application/json' })
    const body = JSON.stringify({
        id: user._id,
        login: user.username,
        email: user.emails && user.emails[0] ? user.emails[0].address : '',
        name: user.profile
            ? (`${user.profile.firstName || ''} ${user.profile.lastName || ''}`).trim() || user.username
            : user.username,
        firstName: (user.profile && user.profile.firstName) || '',
        lastName: (user.profile && user.profile.lastName) || ''
    })
    res.end(body)
})

// Allow all authenticated users to access any registered client.
// Implement role-based logic here if finer-grained access control is needed.
oauth2server.validateUser(function ({ user, client }) {
    return !!user
})

Meteor.startup(async () => {
    // Register the Grafana OAuth client.
    // redirectUris must exactly match what Grafana sends as redirect_uri
    // (constructed as root_url + /login/generic_oauth).
    await oauth2server.registerClient({
        title: 'Grafana Test',
        homepage: 'http://grafana.localhost:8080',
        description: 'Grafana OAuth2 client',
        privacyLink: 'http://grafana.localhost:8080',
        redirectUris: 'http://grafana.localhost:8080/login/generic_oauth',
        grants: 'authorization_code,refresh_token',
        clientId: 'cli_id',
        secret: 'sec1'
    })
})
