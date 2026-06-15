## Prerequisites

- **Node.js 20** (matches the Client Portal Docker build image)
- **npm**
- Optional: **Docker** and **Docker Compose** for containerized runs

## Environment variables

Create `Client_Portal/.env` (this file is gitignored). Use your own values; **do not commit** secrets or production callback URLs.

| Variable | Purpose |
|----------|---------|
| `REACT_APP_REGION` | Region / deployment label (e.g. `sm`) |
| `REACT_APP_API_URL` | Backend API base URL |
| `REACT_APP_ENVIRONMENT` | Environment name (e.g. `development`, `production`) |
| `REACT_APP_SHUFTIPRO_CLIENT_ID` | Shufti Pro client id |
| `REACT_APP_SHUFTIPRO_SECRET_KEY` | Shufti Pro secret |
| `REACT_APP_SHUFTIPRO_BASE_URL` | Shufti Pro API base URL |
| `REACT_APP_SHUFTIPRO_CALLBACK_URL` | Server-side KYC callback URL your backend exposes |

Webpack inlines `REACT_APP_*` variables at build time. The Docker image also supports runtime configuration via `env-config.js` (see `Client_Portal/docker/write-runtime-env.cjs`).

### Example `.env` (placeholders only)

```env
REACT_APP_REGION=sm
REACT_APP_API_URL=https://your-api.example.com
REACT_APP_ENVIRONMENT=development
REACT_APP_SHUFTIPRO_CLIENT_ID=your_client_id
REACT_APP_SHUFTIPRO_SECRET_KEY=your_secret
REACT_APP_SHUFTIPRO_BASE_URL=https://api.shuftipro.com
REACT_APP_SHUFTIPRO_CALLBACK_URL=https://your-backend.example.com/api/v1/kyc/callback
```

## Docker — Client Portal (local, production-like)

From `Client_Portal/`, with `.env` present for compose variable substitution:

```bash
npm run docker:local
```

- Default URL: **http://localhost:8090** (override host port with `DOCKER_LOCAL_PORT` in `.env`)
- Runtime env check: **http://localhost:8090/env-config.js**


## CI/CD

Workflow: **Build & Deploy Client Portal** (`.github/workflows/build-and-deploy.yml`).

- Triggers on push to branch **`Client-Portal`** and on **workflow_dispatch**.
- Builds `./Client_Portal` as a Docker image and pushes to **GHCR** (`ghcr.io/river-prime/salaminv-client-portal`).
- Deploy step SSHs to a configured server and runs `docker compose` against server-side `infra/docker-compose.yml`.

Repository secrets and server paths are required for deploy; see the workflow file for the exact variable names.

