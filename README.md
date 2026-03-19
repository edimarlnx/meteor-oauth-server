# meteor-oauth-server

A [Meteor](https://meteor.com) application configured as an **OAuth 2.0 Authorization Server**, with [Grafana](https://grafana.com) authenticating through it using the **Authorization Code flow**.

## Prerequisites

- [Meteor](https://docs.meteor.com/install.html) (v3+)
- [Docker](https://docs.docker.com/get-docker/) and [Docker Compose](https://docs.docker.com/compose/)
- A host entry mapping `grafana.localhost` to `127.0.0.1`

### Add the host entry

```bash
echo "127.0.0.1 grafana.localhost" | sudo tee -a /etc/hosts
```

## Running the project

### 1. Start the Meteor OAuth server

```bash
meteor run
```

Meteor starts on **http://localhost:3000**. On the first run it will:

- Install npm dependencies automatically
- Create MongoDB collections for OAuth tokens, clients, and auth codes
- Seed a test user (see [Test credentials](#test-credentials))
- Register the Grafana OAuth client

### 2. Start Grafana

Open a second terminal and run:

```bash
cd docker
docker compose up -d
```

This starts two services:

| Service | Description |
|---|---|
| `grafana` | Grafana OSS on **http://grafana.localhost:8080** |
| `grafana-init` | One-shot container that runs after Grafana is healthy: creates the `org1` and `org2` organizations and ensures `grafana.ini` is the authoritative OAuth config source |

To follow Grafana logs in real time:

```bash
docker compose logs -f grafana
docker compose logs grafana-init   # check org creation output
```

To stop Grafana:

```bash
docker compose down
```

## Test credentials

A test user is seeded automatically on the first Meteor startup:

| Field     | Value                   |
|-----------|-------------------------|
| Username  | `testuser`              |
| Password  | `testpassword`          |
| Email     | `testuser@example.com`  |

The test user is pre-configured with the following Grafana org memberships:

| Org    | Role    |
|--------|---------|
| `org1` | Admin   |
| `org2` | Viewer  |

## Testing the OAuth flow

1. Open **http://grafana.localhost:8080**
2. Click **Sign in with Meteor**
3. You are redirected to the Meteor login page at `http://localhost:3000/oauth/authorize`
4. Enter `testuser` / `testpassword` (or click **Fill credentials** in the dev hint)
5. Grafana exchanges the authorization code for an access token and fetches user info
6. You are logged into Grafana as `testuser`, assigned to `org1` (Admin) and `org2` (Viewer)

> **Session reuse:** if you are already logged into the Meteor home page (`http://localhost:3000`), the OAuth authorize page will detect the active session and skip the login form automatically.

## Meteor home page

Visiting **http://localhost:3000** shows a login/profile page:

- **Not logged in** — displays a login form with a "Fill test credentials" shortcut
- **Logged in** — displays user data (ID, username, email, name, Grafana orgs/roles) and a Sign out button

## OAuth endpoints

| Endpoint | Description |
|---|---|
| `GET /oauth/authorize` | Serves the login form; validates OAuth params |
| `POST /oauth/authorize` | Accepts credentials + OAuth params, issues auth code |
| `POST /oauth/token` | Exchanges auth code or refresh token for access token |
| `GET /oauth/ident` | Returns authenticated user info (requires Bearer token) |

## Architecture

```
Browser → Grafana (8080) → clicks "Sign in with Meteor"
Grafana  → GET /oauth/authorize?response_type=code&client_id=...
Meteor   → serves HTML login form
User     → enters credentials
Browser  → POST /meteor-login  (get Meteor login token)
Browser  → POST /oauth/authorize { token, client_id, ... }
Meteor   → 302 → http://grafana.localhost:8080/login/generic_oauth?code=...
Grafana  → POST /oauth/token  (exchange code for access token)
Grafana  → GET /oauth/ident   (fetch user info with Bearer token)
Grafana  → user logged in ✓
```

### Networking

| Call | URL | Why |
|---|---|---|
| Browser → Meteor (authorize) | `http://localhost:3000` | Must be resolvable by the browser |
| Grafana container → Meteor (token, ident) | `http://host.docker.internal:3000` | Server-to-server; `host.docker.internal` resolves to the host machine from inside Docker |

The `docker-compose.yml` adds `extra_hosts: host.docker.internal:host-gateway` for Linux Docker support.

## Grafana organizations and role mapping

Users are assigned to Grafana organizations based on the `profile.grafanaOrgs` field stored in Meteor:

```js
profile: {
  grafanaOrgs: [
    { org: 'org1', role: 'Admin' },
    { org: 'org2', role: 'Viewer' }
  ]
}
```

The `/oauth/ident` endpoint converts this to a `groups` array (e.g. `["org1_Admin", "org2_Viewer"]`), which Grafana maps to orgs and roles via `org_mapping` in `grafana.ini`. Roles are re-synced on every login (`skip_org_role_sync = false`).

Valid roles: `Admin`, `Editor`, `Viewer`.

> **Note:** Grafana does not auto-create organizations. The `grafana-init` service handles this automatically on every `docker compose up`.

## Registered OAuth client

| Field | Value |
|---|---|
| Client ID | `cli_id` |
| Client Secret | `sec1` |
| Redirect URI | `http://grafana.localhost:8080/login/generic_oauth` |
| Grants | `authorization_code`, `refresh_token` |

## Grafana admin

The Grafana admin panel is available at **http://grafana.localhost:8080** with credentials `admin` / `admin`.

> **Important:** do not configure the OAuth provider through the Grafana UI (Admin → Authentication). Settings saved there are stored in the database and override `grafana.ini`. The `grafana-init` service clears those database settings on every startup to keep `grafana.ini` as the single source of truth.
