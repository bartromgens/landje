# syntax=docker/dockerfile:1
# One combined image: Django serves the Angular build (gantry contract L6).
ARG NODE_VERSION
ARG PYTHON_VERSION

FROM node:${NODE_VERSION}-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# The documents that the site shows; app.routes.ts imports them.
COPY docs/achtergrond.md docs/beheerplan.md docs/bodem.md docs/water.md /docs/
RUN npx ng build --source-map

# build.yml exports this stage to upload source maps to Sentry.
FROM scratch AS frontend-dist
COPY --from=frontend /frontend/dist/frontend/browser /

FROM python:${PYTHON_VERSION}-slim AS app
COPY --from=ghcr.io/astral-sh/uv:0.14.0@sha256:63f073253f2826c7776cfd6072c08003422c4ada0ed87c7edc734ad2358f2c7f /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH"
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/ ./
COPY --from=frontend-dist / ./frontend_dist
# WhiteNoise sends the .br and .gz copies by itself. Brotli is only needed to make them, so it
# comes from a throwaway environment and stays out of the app's own.
RUN find frontend_dist -name '*.map' -delete \
 && uv run --isolated --no-cache --frozen --no-dev --group compress \
    python -m whitenoise.compress --quiet frontend_dist \
 && DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput
RUN useradd --create-home app
USER app
ARG GIT_SHA
ENV GIT_SHA=${GIT_SHA}
EXPOSE 8000
CMD ["gunicorn", "config.wsgi", "--bind", "0.0.0.0:8000", "--workers", "3", "--access-logfile", "-"]
