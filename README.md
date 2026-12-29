# GT Compare

**GT Compare** is a database-driven laptop comparison and **0–100 rating engine** built with **Python, FastAPI, PostgreSQL, and Tkinter**, paired with a responsive **HTML/CSS/JavaScript** web interface.

Most spec comparison tools treat every laptop with the same chip name as identical. GT Compare stores each processor and GPU's maximum real-world power potential in normalized master tables and adjusts every laptop's score based on its **actual wattage and TGP limits**—giving realistic, repeatable side-by-side ratings from a single PostgreSQL source of truth.

---

## Key Features

- **Power-Aware 0–100 Rating Engine:** Evaluates laptops across 6 categories—**Performance**, **Gaming**, **Coding & Dev**, **Display**, **Battery & Power**, and **Ports & Compatibility**—accounting for CPU wattage limits and GPU TGP percentages rather than chip names alone.
- **Normalized Relational Schema (PostgreSQL):** Separates reference hardware limits (`cpu_master`, `gpu_master`) from individual laptop configurations (`laptops`) using foreign keys and unique constraints to prevent duplicate entries and keep updates centralized.
- **Cascading Hardware Selection:** Progressive filtering flow (`Laptop Name → CPU → GPU → RAM → Storage`) with live autocomplete search in the web UI so users narrow down exact configurations quickly.
- **Dual Interfaces, Single Source of Truth:**
  - **Web Interface (HTML / CSS / JS):** Dark-themed browser UI fetching live records and computed scores from the FastAPI backend.
  - **Desktop GUI (Python Tkinter):** Native Windows desktop interface styled with a custom dark `clam` theme, horizontal rating bars, and a detailed side-by-side specification table.
- **FastAPI REST Backend:** Exposes JSON API routes backed by PostgreSQL (`psycopg2`) with automatic interactive OpenAPI / Swagger documentation at `/docs`.

---

## Architecture

```text
+----------------------------------+     +----------------------------------+
|  Web UI (HTML / CSS / JavaScript)|     |   Desktop GUI (app.py / Tkinter) |
|  Autocomplete & Cascading Filters|     |   Dark Theme + Specs Comparison  |
+----------------+-----------------+     +----------------+-----------------+
                 |                                        |
                 | HTTP / JSON (localhost:8000)           |
                 v                                        |
+----------------------------------+                      |
|     FastAPI Backend (api.py)     |                      |
|     Served via Uvicorn (/docs)   |                      |
+----------------+-----------------+                      |
                 |                                        |
                 +-------------------+--------------------+
                                     |
                                     v
                     +-------------------------------+
                     |  Scoring Module               |
                     |  (rating_engine.py)           |
                     +---------------+---------------+
                                     |
                                     v
                     +-------------------------------+
                     |  PostgreSQL (psycopg2)        |
                     |  cpu_master | gpu_master |    |
                     |  laptops                      |
                     +-------------------------------+
```

---

## Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Backend API** | Python, FastAPI, Uvicorn | REST endpoints, request validation, and Swagger `/docs` |
| **Database** | PostgreSQL, `psycopg2-binary` | Normalized relational storage and parameterized SQL queries |
| **Scoring Logic** | Pure Python (`rating_engine.py`) | Shared wattage-adjusted 0–100 rating calculations |
| **Web Frontend** | HTML5, CSS3, Vanilla JavaScript | Browser comparison UI communicating with FastAPI |
| **Desktop GUI** | Python Tkinter (`ttk` / `clam` theme) | Native desktop interface with progress bars and specs table |

---

## Database Schema

GT Compare follows a schema-first relational design with three core tables:

1. **`cpu_master`** — Standalone parent table storing each processor's unique name, maximum real-world power ceiling (`max_real_wattage_w`), and normalized `base_score`.
2. **`gpu_master`** — Parent table storing reference laptop GPU records, maximum TGP ratings, and normalized base scores.
3. **`laptops`** — Child table referencing `cpu_master` and `gpu_master` via foreign keys, holding configuration-specific fields including model number, INR pricing, assigned CPU wattage limit, GPU TGP limit, RAM, storage, display specifications, battery and adapter ratings, ports, Wi-Fi, and weight.

### Sample `cpu_master` DDL

```sql
CREATE TABLE IF NOT EXISTS cpu_master (
    id SERIAL PRIMARY KEY,
    cpu_name VARCHAR(100) UNIQUE NOT NULL,
    max_real_wattage_w INTEGER NOT NULL,
    base_score NUMERIC(5, 2) NOT NULL
);
```

Seed inserts use `ON CONFLICT (cpu_name) DO NOTHING` (or `DO UPDATE`) so data-loading scripts remain safe to re-run without creating duplicate rows or failing mid-batch.

---

## Scoring Methodology

Instead of assuming every laptop extracts peak performance from a chip, `rating_engine.py` scales each component's normalized `base_score` (0–100) by the ratio of power the laptop supplies to that component's reference maximum:

```text
effective_cpu_score = base_score * (laptop_cpu_wattage / max_real_wattage_w)
```

For example, if a laptop caps an `Intel Core i7-14650HX` (rated up to `157W`) at `115W`, its CPU efficiency ratio is `115 / 157 = 73.2%`, and its effective CPU score scales down proportionally before feeding into weighted category ratings. The same wattage-scaling principle applies to GPU TGP limits.

**Populating `base_score` Consistently:**
To keep rankings fair across the master tables, `base_score` values are meant to be normalized from a single benchmark source against fixed reference ceilings rather than hand-estimated—for example, using **PassMark** CPU Mark and Single Thread scores blended as:

```text
multi_norm  = min((cpu_mark / MULTI_CEILING) * 100, 100)
single_norm = min((thread_mark / SINGLE_CEILING) * 100, 100)
base_score  = round(0.7 * multi_norm + 0.3 * single_norm, 2)
```

*(Base TDP values from bulk public CSV datasets generally differ from peak turbo limits, so `max_real_wattage_w` can be refined selectively for high-priority laptop CPUs as the dataset grows.)*

---

## Project Structure

```text
GT-Compare/
├── api.py             # FastAPI backend server & REST routes
├── app.py             # Tkinter desktop GUI application
├── rating_engine.py   # Shared 0–100 wattage-adjusted scoring logic
├── index.html         # Single-file HTML/CSS/JS web frontend (adjust if renamed)
└── README.md          # Project documentation
```

---

## Getting Started

### Prerequisites

- **Python 3.x** (developed and run on **Python 3.15**)
- **PostgreSQL** installed and running locally on port `5432`

### 1. Install Dependencies

Open a terminal inside the project directory and install the required Python packages into your active interpreter or virtual environment:

```bash
python -m pip install fastapi uvicorn psycopg2-binary
```

### 2. Configure PostgreSQL

1. Create a local PostgreSQL database (for example, `gt_compare`) using pgAdmin or `psql`.
2. Create the `cpu_master`, `gpu_master`, and `laptops` tables and seed your initial laptop records.
3. Update the database connection settings inside your project configuration (keep real passwords out of version control by using local environment variables or an untracked config file).

### 3. Run the FastAPI Backend & Web UI

Start the API server from the project root directory:

```bash
python -m uvicorn api:app --reload
```

- Server base URL: `http://127.0.0.1:8000`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`
- Core endpoints include `/laptops` (available records and filter data) and `/compare` (side-by-side rating breakdown).

With Uvicorn running in the terminal, open the web UI HTML file in your browser to compare laptops live against PostgreSQL.

### 4. Run the Desktop GUI

In a second terminal tab from the project root directory, run:

```bash
python app.py
```

The Tkinter desktop window displays cascading selection controls, weighted 0–100 progress bars for all six categories, and a detailed specification table comparing model number, INR price, CPU wattage percentage, GPU TGP percentage, RAM, storage, display, battery/adapter, ports, and Wi-Fi/weight.

---

## Troubleshooting

- **`ModuleNotFoundError: No module named 'fastapi'`:** Ensure your terminal and editor point to the same Python interpreter (or `.venv`) where `fastapi`, `uvicorn`, and `psycopg2-binary` were installed.
- **`Could not import module "api"`:** Confirm your terminal's current working directory is the project root containing `api.py` before running `uvicorn`.
- **Port `8000` already in use:** Stop any previous Uvicorn process or pass `--port 8001` to run on another port.
- **PostgreSQL connection error:** Verify the PostgreSQL service is running (`services.msc` on Windows) and matches your configured host, port, database name, and password.

---

## Roadmap

- **Larger Hardware Catalog:** Scale beyond the initial 5-laptop MVP using bulk CSV ingestion pipelines (`psycopg2.extras.execute_values` with `ON CONFLICT` upserts) covering current laptop models, CPUs, and GPUs.
- **Environment & Secret Management:** Move database credentials cleanly into `.env` configuration loaded via environment variables.
- **Automated Testing:** Add `pytest` unit tests covering `rating_engine.py` edge cases (wattage capping, tie handling, and missing optional specs).
- **Containerized Setup:** Add Docker / Docker Compose files to spin up PostgreSQL and FastAPI in one command.

---

## Author

**Suman Kumar**
Backend Developer — Python · FastAPI · PostgreSQL · SQL
Pune, Maharashtra, India
Email: sumankumar84027@gmail.com


## Screenshots

### Code and database

**Display scoring code**

![Display scoring code](screenshots/Screenshot%202026-12-23%20214902.png)

**API GPU display formatting**

![API GPU display formatting](screenshots/Screenshot%202026-12-23%20214912.png)

**Desktop laptop selector**

![Desktop laptop selector](screenshots/Screenshot%202026-12-23%20214918.png)

### Web comparison overview

**Web comparison overview**

![Web comparison overview](screenshots/Screenshot%202026-12-23%20215152.png)

**Web detailed specifications**

![Web detailed specifications](screenshots/Screenshot%202026-12-23%20215201.png)

### Desktop and database views

**Desktop selector event handling**

![Desktop selector event handling](screenshots/Screenshot%202026-12-23%20215242.png)

**Desktop comparison overview**

![Desktop comparison overview](screenshots/Screenshot%202026-12-23%20215536.png)

**PostgreSQL column schema**

![PostgreSQL column schema](screenshots/Screenshot%202026-12-23%20220652.png)

**PostgreSQL laptop records**

![PostgreSQL laptop records](screenshots/Screenshot%202026-12-23%20220744.png)

**PostgreSQL hardware specifications**

![PostgreSQL hardware specifications](screenshots/Screenshot%202026-12-23%20220803.png)

### Desktop usage profiles

**Desktop programming**

![Desktop programming](screenshots/Screenshot%202026-12-24%20233313.png)

**Desktop video editing**

![Desktop video editing](screenshots/Screenshot%202026-12-24%20233329.png)

**Desktop gaming**

![Desktop gaming](screenshots/Screenshot%202026-12-24%20233345.png)

**Desktop travel friendly**

![Desktop travel friendly](screenshots/Screenshot%202026-12-24%20233357.png)

### Web usage profiles

**Web balanced**

![Web balanced](screenshots/Screenshot%202026-12-24%20233503.png)

**Web balanced reversed**

![Web balanced reversed](screenshots/Screenshot%202026-12-24%20234648.png)

**Web programming**

![Web programming](screenshots/Screenshot%202026-12-24%20234828.png)

**Web video editing**

![Web video editing](screenshots/Screenshot%202026-12-24%20234836.png)

**Web study**

![Web study](screenshots/Screenshot%202026-12-24%20234844.png)

**Web gaming**

![Web gaming](screenshots/Screenshot%202026-12-24%20234852.png)

**Web travel friendly**

![Web travel friendly](screenshots/Screenshot%202026-12-24%20234858.png)


