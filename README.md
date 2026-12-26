# Landje

A small website about a piece of land in the Polder over den Graaf, the Netherlands: grassland, ponds and a poplar forest. Django + DRF backend, Angular Material frontend, one container image, built with [gantry](https://github.com/bartromgens/gantry). What it is for and what comes next is in [docs/brief.md](docs/brief.md).

## Local development

Requires uv, Node (version in `frontend/.nvmrc`) and Docker.

```bash
make install
docker compose up -d db
cp backend/config/settings_local.py.example backend/config/settings_local.py
uv --directory backend run python manage.py migrate
uv --directory backend run python manage.py createsuperuser
uv --directory backend run python manage.py runserver
npm --prefix frontend start        # http://localhost:4200, proxies /api to Django
```

After changing the API, regenerate the typed client with `npm --prefix frontend run api`.

## Checks

```bash
make fix     # format and autofix
make check   # lint and types
make test    # unit and integration tests, diff coverage
make e2e     # Playwright against the full Compose stack
```
