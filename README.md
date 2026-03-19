# meteor-oauth-server

> **For testing purposes only.** This project is intended as a local development and learning environment. Do not use it in production.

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
- Seed two test users in MongoDB (see [Test credentials](#test-credentials))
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
| `grafana-init` | One-shot container that runs after Grafana is healthy: clears any SSO settings saved via the UI, creates orgs, creates test users, and assigns org roles via the Grafana API |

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

Two test users are seeded automatically on the first Meteor startup. Their Grafana org memberships are created by the `grafana-init` service and are not stored in Meteor — OAuth is used for authentication only.

| Username    | Password       | Email                    |
|-------------|----------------|--------------------------|
| `testuser`  | `testpassword` | `testuser@example.com`   |
| `testuser2` | `testpassword2`| `testuser2@example.com`  |

Grafana org memberships (managed by `grafana-init`, not by OAuth):

| User        | org1    | org2    |
|-------------|---------|---------|
| `testuser`  | Admin   | Viewer  |
| `testuser2` | Viewer  | Admin   |

## Testing the OAuth flow

1. Open **http://grafana.localhost:8080**
2. Click **Sign in with Meteor**
3. You are redirected to the Meteor login page at `http://localhost:3000/oauth/authorize`
4. Enter credentials for either test user (or click **Fill credentials** in the dev hint for `testuser`)
5. Grafana exchanges the authorization code for an access token and fetches user info
6. You are logged in with the org memberships pre-assigned in Grafana

> **Session reuse:** if you are already logged into the Meteor home page (`http://localhost:3000`), the OAuth authorize page will detect the active session and skip the login form automatically.

## Meteor home page

Visiting **http://localhost:3000** shows a login/profile page:

- **Not logged in** — displays a login form with a "Fill test credentials" shortcut
- **Logged in** — displays user data (ID, username, email, name) and a Sign out button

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

## Authorization model: OAuth only handles authentication

This project uses a **split responsibility** model:

| Responsibility | Handled by |
|---|---|
| **Authentication** (who is the user) | Meteor OAuth server |
| **Authorization** (what the user can access) | Grafana, managed via API |

Grafana is configured with `skip_org_role_sync = true`, which means it **never** reads org memberships or roles from the OAuth response. Once a user is logged in, Grafana uses whatever org/role data is stored in its own database — OAuth cannot change it.

### What this means in practice

Orgs, users, and role assignments **must be managed directly via the Grafana HTTP API** (or through `grafana-init` at startup). The OAuth server has no influence over what a user can see or do inside Grafana after authentication.

This is intentional: it gives full control over access management to the application layer, independently of the identity provider.

### Grafana API — key endpoints

All calls below use HTTP Basic Auth with the admin credentials (`admin:admin`).

**Organizations:**

```bash
# List all orgs
GET /api/orgs

# Create an org
POST /api/orgs
{ "name": "my-org" }

# Get org by name (to fetch its numeric ID)
GET /api/orgs/name/my-org
```

**Users:**

```bash
# Create a user (login must match the email returned by /oauth/ident)
POST /api/admin/users
{ "name": "...", "email": "user@example.com", "login": "user@example.com", "password": "..." }

# Look up a user by email
GET /api/users/lookup?loginOrEmail=user@example.com
```

**Org membership and roles:**

```bash
# Add user to an org (roles: Admin, Editor, Viewer)
POST /api/orgs/{orgId}/users
{ "loginOrEmail": "user@example.com", "role": "Admin" }

# Update a user's role in an org
PATCH /api/orgs/{orgId}/users/{userId}
{ "role": "Viewer" }

# Remove a user from an org
DELETE /api/orgs/{orgId}/users/{userId}
```

> **Important:** the `login` field when creating a Grafana user must match exactly what the OAuth server returns in the `login` field of `/oauth/ident`. In this project, both are set to the user's email address.

### How `grafana-init` works

On every `docker compose up`, `grafana-init` provisions the test environment via the Grafana API:

1. Creates `org1` and `org2` if they do not exist
2. Creates `testuser@example.com` and `testuser2@example.com` if they do not exist
3. Assigns roles in each org (idempotent: updates if already a member)
4. Removes both users from Main Org so their only memberships are `org1` and `org2`

To add users or orgs in your own project, extend the `grafana-init` script in `docker-compose.yml` or call the Grafana API directly.

Valid roles: `Admin`, `Editor`, `Viewer`.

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
