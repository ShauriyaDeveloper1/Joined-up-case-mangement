# Run OneStory locally

OneStory runs as two services. The React frontend serves the landing page and workspace. The FastAPI backend provides the API and stores local data in SQLite. The steps below use Windows PowerShell and work without Docker.

## Prerequisites

- Python 3.12 with the Windows Python launcher (`py`).
- Node.js 24 with npm. The local setup was verified with Python 3.12.10 and Node.js 24.14.0.

Run the commands from the repository root unless you have already changed to the indicated directory.

## 1. Start the backend

In the first PowerShell terminal, create the virtual environment and install the dependencies. These are first-time setup steps.

```powershell
Set-Location backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Set the local database and apply the migrations. Run this block in the backend terminal whenever you start a new session.

```powershell
$onestoryBackend = (Get-Location).Path
$onestoryPython = Join-Path $onestoryBackend '.venv\Scripts\python.exe'
$env:DEBUG = 'true'
$env:DATABASE_URL = 'sqlite:///' + ($onestoryBackend.Replace('\', '/')) + '/onestory_dev.db'
& $onestoryPython -m alembic upgrade head
```

To use the demo accounts, load the synthetic data once. The seed script also exports a sample JSON file. Running it from `uploads/demo-seed` keeps that export with the ignored local files. The second script adds sample workflows and cases.

```powershell
New-Item -ItemType Directory -Force -Path 'uploads/demo-seed' | Out-Null
Push-Location 'uploads/demo-seed'
try {
    & $onestoryPython (Join-Path $onestoryBackend 'seed.py')
} finally {
    Pop-Location
}
& $onestoryPython seed_demo_case.py
```

Start the API and leave the terminal running.

```powershell
& $onestoryPython -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## 2. Start the frontend

Open a second PowerShell terminal at the repository root. Run `npm.cmd ci` on first setup and after updating the lockfile.

```powershell
Set-Location frontend
npm.cmd ci
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8000'
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

| Open | Address |
| --- | --- |
| Landing page | [http://127.0.0.1:5173/](http://127.0.0.1:5173/) |
| Sign-in page | [http://127.0.0.1:5173/login](http://127.0.0.1:5173/login) |
| Swagger API docs | [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) |
| API health check | [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health) |

## 3. Sign in

The seeded demo accounts use the password `DemoPass123!`.

| Role | Email |
| --- | --- |
| Student | `maya.student@onestory.edu` |
| Case owner | `olivia.owner@onestory.edu` |

Press **Ctrl+C** in each terminal to stop the services. Case data stays in `backend/onestory_dev.db`.

## Checks and troubleshooting

- **The frontend cannot reach the API.** Open the health check and confirm it returns `"status":"ok"`. If you changed `VITE_API_BASE_URL`, restart the frontend.
- **Windows blocks SQLAlchemy’s native extension.** From `backend`, reinstall SQLAlchemy’s pure-Python build in the same virtual environment and rerun the backend startup commands.

  ```powershell
  $onestoryPython = Join-Path (Get-Location).Path '.venv\Scripts\python.exe'
  $onestorySqlAlchemy = & $onestoryPython -c "from importlib.metadata import version; print(version('SQLAlchemy'))"
  $env:DISABLE_SQLALCHEMY_CEXT = '1'
  & $onestoryPython -m pip install --force-reinstall --no-deps --no-binary=SQLAlchemy "SQLAlchemy==$onestorySqlAlchemy"
  ```

- **Vite cannot write its temporary config file.** From `frontend`, use the native config loader with the same API URL.

  ```powershell
  npm.cmd run dev -- --configLoader native --host 127.0.0.1 --port 5173 --strictPort
  ```

- **Run the backend tests.** In the configured backend terminal, run `& $onestoryPython -m pytest -q`.
- **Build the frontend.** With `VITE_API_BASE_URL` set in the frontend terminal, run `npm.cmd run build`. The bundle is written to `frontend/dist`.

See the [backend README](backend/README.md) for the optional PostgreSQL and Docker Compose setup.
