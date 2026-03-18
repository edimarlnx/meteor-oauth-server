# meteor-oauth-server

## Project Goal

Configure Meteor as an OAuth2 authorization server and make Grafana authenticate through it using the Authorization Code flow.

## Architecture

- **Meteor app** — OAuth2 server (runs on port 3000)
- **Grafana** — runs via Docker on port 8080, authenticates via Meteor OAuth2

## Key Files

| File | Purpose |
|------|---------|
| `server/oauth2server.js` | OAuth2 server setup, routes, client registration, `/oauth/ident` endpoint |
| `server/main.js` | Meteor startup, publications |
| `docker/docker-compose.yml` | Grafana container setup |
| `docker/grafana/grafana.ini` | Grafana configuration (server, auth, security) |
| `packages/oauth2-server/` | Local Meteor package wrapping `@node-oauth/oauth2-server` v5.1.0 |

## OAuth2 Configuration

**Package:** `meteor/leaonline:oauth2-server` (local package at `packages/oauth2-server/`)

**Routes:**
- `POST /oauth/token` — issue access/refresh tokens
- `GET/POST /oauth/authorize` — authorization endpoint
- `GET /oauth/error` — error page
- `GET /oauth/ident` — authenticated route, returns user info (id, login, email, name)

**Token lifetimes:**
- Access token: 3600s (1 hour)
- Refresh token: 1209600s (14 days)
- Authorization code: 300s (5 minutes)

**Registered Grafana client:**
- `clientId`: `cli_id`
- `secret`: `sec1`
- `redirectUris`: `http://grafana.localhost:8080/login/generic_oauth`
- `grants`: `authorization_code`, `refresh_token`

**MongoDB collections:**
- `oauth_access_tokens`
- `oauth_refresh_tokens`
- `oauth_clients`
- `oauth_auth_codes`

## Test User

Seeded automatically on first startup (in `server/main.js`):
- **username**: `testuser`
- **password**: `testpassword`
- **email**: `testuser@example.com`

## User Validation

All authenticated users are allowed. `validateUser` returns `!!user`. To add role-based access, replace the logic in `server/oauth2server.js` and add the `alanning:roles` package.

## `/oauth/ident` Response Shape

```json
{
  "id": "<userId>",
  "login": "<username>",
  "email": "<email>",
  "firstName": "<firstName>",
  "lastName": "<lastName>",
  "name": "<firstName lastName>"
}
```

## Grafana OAuth2 Integration

Configured in `docker/grafana/grafana.ini` via `[auth.generic_oauth]`. Uses `host.docker.internal` (not `localhost`) so Grafana inside Docker can reach Meteor running on the host.

- **Auth URL:** `http://host.docker.internal:3000/oauth/authorize`
- **Token URL:** `http://host.docker.internal:3000/oauth/token`
- **API URL (user info):** `http://host.docker.internal:3000/oauth/ident`
- **Client ID:** `cli_id` / **Client Secret:** `sec1`
- **root_url:** `http://grafana.localhost:8080/` (external URL, determines the OAuth callback)

`docker-compose.yml` adds `extra_hosts: host.docker.internal:host-gateway` for Linux Docker support.

## Authorization Flow

```
Browser → Grafana (8080) → clicks "Sign in with Meteor"
Grafana  → GET /oauth/authorize?response_type=code&client_id=cli_id&redirect_uri=...&state=...
Meteor   → serves login form (HTML)
User     → enters testuser / testpassword
Browser  → POST /meteor-login (get login token)
Browser  → POST /oauth/authorize { token, client_id, redirect_uri, ..., allowed=true }
Meteor   → redirect to http://grafana.localhost:8080/login/generic_oauth?code=...&state=...
Grafana  → POST /oauth/token (exchange code for access token)
Grafana  → GET /oauth/ident (fetch user info with Bearer token)
Grafana  → user logged in ✓
```

## Running the Project

```bash
# Start Meteor OAuth server
meteor run

# Start Grafana (from docker/ directory)
cd docker && docker-compose up -d
```

## Development Notes

- Code comments must be in English.
- `packages/oauth2-server/` is a local Meteor package (not from Atmosphere/npm) — changes here take effect immediately without publishing.
- Grafana's `grafana.ini` is mounted as a volume; restart the container after changes.
- The `allowBearerTokensInQueryString` is disabled — tokens must be sent in the `Authorization` header.
