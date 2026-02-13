#!/bin/bash
set -e

# Wait for PostgreSQL to be ready
echo "Waiting for PostgreSQL..."
while ! python -c "
import socket
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
try:
    s.connect(('db', 5432))
    s.close()
    exit(0)
except Exception:
    exit(1)
" 2>/dev/null; do
    echo "PostgreSQL is not ready yet. Retrying in 2 seconds..."
    sleep 2
done
echo "PostgreSQL is ready."

# Only run migrations for the web server process, not Celery workers/beat/flower
if echo "$@" | grep -qE "runserver|gunicorn|uvicorn"; then
    echo "Applying database migrations..."
    python manage.py migrate --noinput
fi

echo "Starting: $@"
exec "$@"
