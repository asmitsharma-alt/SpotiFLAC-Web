# SpotiFLAC Web

Self-hosted web interface for SpotiFLAC — download lossless music from Deezer and other providers, accessible from any browser on your network.

## Features

- 🎵 Resolve Spotify / Tidal / Apple Music URLs → fetch track list
- ⬇ Download tracks as FLAC/MP3 directly to your browser (ZIP or individual)
- 🔍 Text search across Spotify catalogue
- 📡 Real-time progress via WebSocket
- 🕑 Download history & named profiles
- 🔒 IP allowlist for private self-hosting
- 🐳 Single-command Docker deployment

## Quick Start (Local Dev)

### 1. Python backend

```bash
cd SpotiFLAC-Web

# Install dependencies
pip install -r requirements.txt

# Copy and edit env
cp .env.example .env

# Start backend (port 8080)
python -m uvicorn web.server:app --host 0.0.0.0 --port 8080 --reload
```

### 2. React frontend (hot-reload)

```bash
cd frontend
npm install
npm run dev       # Vite dev server on port 5173, proxies /api to :8080
```

Open http://localhost:5173

### 3. Production build (serve everything from FastAPI)

```bash
cd frontend
npm run build     # Outputs to frontend/dist/

cd ..
python -m uvicorn web.server:app --host 0.0.0.0 --port 8080
```

Open http://localhost:8080

---

## Docker Deployment (VPS)

### Requirements
- Docker + Docker Compose
- ffmpeg is bundled inside the container

```bash
# Clone / copy project to your VPS
git clone ... SpotiFLAC-Web
cd SpotiFLAC-Web

# Build the frontend first
cd frontend && npm install && npm run build && cd ..

# Configure
cp .env.example .env
nano .env   # Set ALLOWED_IPS to your home IP

# Start
docker compose up -d

# View logs
docker compose logs -f
```

The app will be available at http://your-server:8080

---

## Configuration (`.env`)

| Variable | Default | Description |
|---|---|---|
| `HOST` | `0.0.0.0` | Bind address |
| `PORT` | `8080` | Listen port |
| `ALLOWED_IPS` | *(empty = all)* | Comma-separated allowed IPs |
| `DATA_DIR` | `./data` | Persistent storage (settings, profiles, history) |
| `TEMP_DIR` | `./tmp` | Temp download files (auto-cleaned after 1 hour) |
| `JOB_TTL_SECONDS` | `3600` | How long to keep download temp files |
| `QOBUZ_LOCAL_API_URL` | `http://localhost:8000` | Qobuz local proxy URL |

### IP Allowlist

To restrict access to your home IP only:

```bash
ALLOWED_IPS=203.0.113.42
```

To allow multiple IPs:

```bash
ALLOWED_IPS=203.0.113.42,192.168.1.100
```

Leave empty for open access (useful behind a VPN/Tailscale).

---

## Project Structure

```
SpotiFLAC-Web/
├── web/                    # FastAPI backend
│   ├── server.py           # Main app entry point
│   ├── config.py           # Environment config
│   ├── middleware.py       # IP allowlist middleware
│   └── api/
│       ├── routes.py       # All 28 REST + WebSocket endpoints
│       ├── websocket.py    # WebSocket broadcast manager
│       └── download_manager.py  # Job-based download system
├── SpotiFLAC/              # Existing backend (providers + core)
│   ├── providers/          # 13 music providers (Deezer, Tidal, etc.)
│   └── core/               # HTTP, models, lyrics, metadata, tagger...
├── frontend/               # Vite + React frontend
│   ├── src/
│   │   ├── components/     # Layout, SearchBar, TrackTable, etc.
│   │   ├── hooks/          # useWebSocket
│   │   ├── store/          # Zustand global state
│   │   └── api/            # REST client
│   └── dist/               # Production build output
├── data/                   # Runtime data (gitignored)
├── tmp/                    # Temp downloads (gitignored)
├── Dockerfile
├── docker-compose.yml
└── requirements.txt
```

---

## API Docs

When running, interactive API docs are available at:
- Swagger UI: http://localhost:8080/api/docs
- ReDoc:       http://localhost:8080/api/redoc

---

## Legal Notice

This software is for **personal, private use only**. Running it as a public service to enable mass downloading of copyrighted music may violate the Terms of Service of the music providers and applicable copyright law. Use responsibly.
