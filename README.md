# NobarAnime 🎬

Platform streaming anime **fullstack dalam satu container**: React 19 + Hono/Bun. Backend mengambil data langsung dari Otakudesu, **tanpa database**, lalu menyimpannya sebentar di cache memori.

[![GHCR](https://img.shields.io/badge/ghcr.io-ridhoarmand%2Fnobaranime-2496ED?logo=docker&logoColor=white)](https://github.com/ridhoarmand/nobaranime/pkgs/container/nobaranime)

---

## Kenapa Ringan?

- Tanpa MySQL, Drizzle, migrasi, atau cron scheduler.
- Cache memori dengan TTL, in-flight dedup, stale fallback, dan eviction LRU.
- Server di-bundle menjadi satu file **±1,2 MB**; runtime image **tanpa `node_modules`**.
- PWA precache **±574 KB** (sebelumnya ±2,2 MB).
- Asset memakai gzip + `Cache-Control: immutable`.
- Startup **±130–220 ms**; response cache **1–5 ms**.

---

## Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| **Frontend (`client/`)** | React 19, Vite, Tailwind CSS v4, TanStack Query, React Router v7, LocalStorage |
| **Backend (`server/`)** | Bun, Hono, Cheerio, in-memory TTL cache |
| **Container** | Multi-stage Dockerfile, image GHCR multi-arch (`amd64` + `arm64`) |

---

## Struktur Project

```text
nobaranime/
├── client/                     # React + Vite + PWA
│   ├── src/
│   ├── public/                 # Icon PWA
│   └── vite.config.ts
├── server/                     # Hono API + live scraper
│   ├── src/
│   │   ├── lib/cache.ts        # TTL cache + dedup + stale fallback + LRU
│   │   ├── lib/request.ts      # liveFetch (fail fast, concurrency limit)
│   │   ├── routes/             # API routes
│   │   ├── services/scraper/   # Parser Otakudesu
│   │   └── index.ts            # Server + static SPA
│   └── docs/API_DOCS.md
├── .github/workflows/deploy.yml
├── Dockerfile
├── docker-compose.yml          # Deploy image GHCR
├── docker-compose.dev.yml      # Build image lokal
├── package.json                # Satu manifest untuk client + server
└── bun.lock                    # Satu lockfile
```

---

## 🚀 Deploy di Server (GHCR)

Cara paling praktis: server hanya perlu Docker + file `docker-compose.yml`, lalu pull image dari GHCR.

### 1. Prasyarat

- Docker Engine
- Docker Compose plugin (`docker compose`)

### 2. Ambil project

```bash
git clone https://github.com/ridhoarmand/nobaranime.git
cd nobaranime
```

Atau cukup copy `docker-compose.yml` ke server.

### 3. Pull & jalankan

```bash
docker compose pull
docker compose up -d
```

Cek status dan health:

```bash
docker compose ps
curl http://localhost:8000/health
```

Buka `http://IP-SERVER:8000`.

### 4. Update ke versi terbaru

```bash
docker compose pull
docker compose up -d
```

Compose memakai `pull_policy: always`, jadi `docker compose up -d` juga akan mengambil image terbaru.

### 5. Jika package GHCR masih private

Login sekali di server memakai Personal Access Token dengan scope `read:packages`:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u ridhoarmand --password-stdin
```

Supaya server tidak perlu login, buka GitHub → **Packages** → `nobaranime` → **Package settings** → ubah visibility menjadi **Public**.

### 6. Konfigurasi opsional

Buat `.env` di folder yang sama dengan `docker-compose.yml`:

```env
# Port host (container selalu 8000)
PORT=8000

# Domain sumber scrape
BASE_URL=https://otakudesu.blog

# Pin versi image (opsional)
# NOBARANIME_IMAGE=ghcr.io/ridhoarmand/nobaranime:sha-abc1234
```

Docker Compose membaca `.env` otomatis.

---

## 🐳 Build Image Sendiri

Untuk build dari source (tanpa GHCR):

```bash
docker compose -f docker-compose.dev.yml up -d --build
```

Atau manual:

```bash
docker build -t nobaranime:local .
docker run -d --name nobaranime -p 8000:8000 nobaranime:local
```

---

## 📦 Publish ke GHCR (GitHub Actions)

Workflow `.github/workflows/deploy.yml` otomatis build image **multi-arch** (`linux/amd64`, `linux/arm64`) dan push ke:

```text
ghcr.io/ridhoarmand/nobaranime
```

Workflow berjalan saat:

- push ke branch `master`
- push tag `v*.*.*` (misalnya `v2.0.0`)
- manual lewat **Actions → Build & Push GHCR image → Run workflow**

Tag yang dihasilkan:

| Tag | Kapan |
| :--- | :--- |
| `latest` | push ke `master` |
| `sha-xxxxxxx` | setiap build |
| `master` | push ke `master` |
| `v2.0.0`, `2.0.0` | push tag versi |

Setelah workflow pertama selesai, package muncul di **GitHub → Packages**. Ubah visibility menjadi **Public** jika server tidak ingin login.

---

## 💻 Development Lokal

### Prasyarat

- [Bun](https://bun.sh) v1.0+

### Setup

```bash
cp .env.example .env
bun install
bun run dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:8000`
- Vite mem-proxy `/api` ke server Bun.

### Script

```bash
bun run dev          # client + server
bun run dev:client   # Vite saja
bun run dev:server   # Bun saja
bun run typecheck
bun run lint
bun run build
bun run start        # jalankan hasil build
```

---

## 🧠 Cara Kerja Live Scraper

```text
Client → Hono /api/* → cache (TTL) → parser Cheerio → Otakudesu
                          │
                          └─ data lama dipakai jika upstream gagal
```

- **TTL cache** per jenis data (list 5 menit, detail 10 menit, episode 5 menit, direktori/genre 1 jam, dll).
- **In-flight dedup**: request bersamaan untuk data yang sama hanya memicu satu scrape.
- **Stale fallback**: jika Otakudesu error, cache lama (hingga ±24 jam) tetap disajikan.
- **Fail fast**: timeout 8 detik tanpa retry panjang.
- **Concurrency limit**: maksimal 3 request halaman bersamaan; mirror episode 5 paralel.
- **LRU eviction**: maksimal 500 entri cache, entri paling jarang dipakai dibuang lebih dulu.
- Tombol **Sync** di halaman detail/episode berfungsi sebagai cache-bust.

Konsekuensi: request pertama bisa 0,2–2,5 detik, request berikutnya hampir instan. Jika Otakudesu down, data lama tetap tampil sampai cache kedaluwarsa.

### Performa Hasil Uji

| Skenario | Waktu |
| :--- | :--- |
| Startup sampai `/health` | 130–220 ms |
| API dari cache | 1–5 ms |
| Latest episode pertama | ±300 ms |
| Detail anime | ±210–290 ms |
| Episode + 10 mirror | ±1,4–1,6 detik |
| Batch | ±210–250 ms |

Angka dapat bervariasi tergantung response Otakudesu.

---

## 📡 API Endpoints

Semua endpoint tersedia di `/api/*` tanpa API key. Dokumentasi lengkap: [`server/docs/API_DOCS.md`](server/docs/API_DOCS.md).

| Method | Endpoint | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check |
| `GET` | `/api/ongoing?page=1` | Anime ongoing |
| `GET` | `/api/latest-episodes?page=1` | Rilis episode terbaru |
| `GET` | `/api/completed?page=1` | Anime completed |
| `GET` | `/api/anime-list?page=1&initial=A` | Direktori anime |
| `GET` | `/api/search?q=naruto` | Pencarian |
| `GET` | `/api/anime/:endpoint` | Detail anime + episode |
| `GET` | `/api/episode/:endpoint` | Stream & download episode |
| `GET` | `/api/batch/:endpoint` | Link batch |
| `GET` | `/api/genres` | Daftar genre |
| `GET` | `/api/genres/:genre?page=1` | Anime per genre |
| `GET` | `/api/schedule` | Jadwal mingguan |
| `POST` | `/api/anime/:endpoint/sync` | Paksa scrape ulang anime |
| `POST` | `/api/episode/:endpoint/sync` | Paksa scrape ulang episode |

---

## 🔧 Environment Variables

| Variable | Default | Keterangan |
| :--- | :--- | :--- |
| `PORT` | `8000` | Port server (di Compose: port host) |
| `BASE_URL` | `https://otakudesu.blog` | Domain sumber scrape |
| `CLIENT_DIST_PATH` | `./client/dist` | Lokasi build frontend |
| `NOBARANIME_IMAGE` | `ghcr.io/ridhoarmand/nobaranime:latest` | Override image Compose |

---

## 📦 Isi Runtime Image

Stage akhir hanya berisi:

- Bun runtime + `curl` (untuk healthcheck)
- `server/dist/index.js` (self-contained, ±1,2 MB)
- `client/dist` (SPA + PWA, precache ±574 KB)
- `docker-entrypoint.sh`

Tidak ada `node_modules`, source TypeScript, atau build tools di image runtime.
