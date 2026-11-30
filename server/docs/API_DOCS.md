# NobarAnime API

Base URL: `http://localhost:8000/api`

Tidak ada autentikasi / API key. Semua data diambil langsung dari Otakudesu dan di-cache di memori proses.

## Format Response

Sukses:

```json
{
  "status": true,
  "page": 1,
  "per_page": 25,
  "total": 150,
  "total_pages": 6,
  "data": []
}
```

Error:

```json
{
  "status": false,
  "message": "Gagal mengambil data dari sumber"
}
```

---

## Daftar Endpoint

| Method | Path | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check |
| `GET` | `/ongoing?page=1` | Anime ongoing |
| `GET` | `/latest-episodes?page=1` | Rilisan episode terbaru |
| `GET` | `/completed?page=1` | Anime completed |
| `GET` | `/anime-list?page=1&initial=A` | Direktori anime (filter huruf awal) |
| `GET` | `/search?q=naruto&limit=6` | Pencarian anime |
| `GET` | `/anime/:endpoint` | Detail anime + episode + batch + rekomendasi |
| `GET` | `/episode/:endpoint` | Stream & link download episode |
| `GET` | `/batch/:endpoint` | Link download batch |
| `GET` | `/genres` | Daftar genre |
| `GET` | `/genres/:genre?page=1` | Anime berdasarkan genre |
| `GET` | `/schedule` | Jadwal rilis mingguan |
| `POST` | `/anime/:endpoint/sync` | Paksa scrape ulang detail anime |
| `POST` | `/episode/:endpoint/sync` | Paksa scrape ulang episode |

---

## Contoh

### Ongoing / Latest / Completed

```bash
curl "http://localhost:8000/api/ongoing?page=1"
```

Item berisi `id`, `title`, `endpoint`, `thumb`, `status`, `available_eps`, `last_episode_number`, `last_episode_date`, dan `broadcast_day`.

### Detail Anime

```bash
curl "http://localhost:8000/api/anime/youjo-senki-s2-sub-indo"
```

Field penting:

- `endpoint` — slug anime
- `episodes[]` — `id`, `title`, `episode_number`, `endpoint`, `date`
- `batches[]` — `id`, `title`, `endpoint`
- `genres[]` — `id`, `name`
- `recommendations[]` — `id`, `title`, `endpoint`, `thumb`

### Episode

```bash
curl "http://localhost:8000/api/episode/skyb-episode-9-sub-indo"
```

Field penting:

- `streams[]` — `provider`, `quality`, `url`, `is_default`
- `downloads` — objek per resolusi (`360p`, `480p`, `720p`, `1080p`)
- `prev_episode` / `next_episode` — endpoint episode tetangga
- `anime` — ringkasan anime induk

### Batch

```bash
curl "http://localhost:8000/api/batch/yusen-s2-batch-sub-indo"
```

`download_links` berisi objek per resolusi dengan item `{ title, url, size }`.

### Genre

```bash
curl "http://localhost:8000/api/genres"
curl "http://localhost:8000/api/genres/action?page=1"
```

Nama genre tidak peka huruf besar/kecil; server memetakan nama ke slug Otakudesu.

### Schedule

```bash
curl "http://localhost:8000/api/schedule"
```

Response `data` berisi objek per hari: `Senin`, `Selasa`, ..., `Minggu`, `Random`.

---

## Cache & Sync

- TTL list: 5 menit
- TTL detail anime: 10 menit
- TTL episode: 5 menit
- TTL batch: 30 menit
- TTL direktori & genre: 1 jam
- TTL schedule: 30 menit
- TTL search: 10 menit

`POST .../sync` menghapus cache terkait lalu scrape ulang. Jika upstream gagal, cache lama (hingga ±24 jam) tetap disajikan.
