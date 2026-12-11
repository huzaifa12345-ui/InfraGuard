"""InfraGuard WSGI entry point and CLI runner."""

from __future__ import annotations

import os

from dotenv import load_dotenv

load_dotenv()

from app import create_app  # noqa: E402

app = create_app(os.getenv("FLASK_ENV", "development"))


def main() -> None:
    """Serve InfraGuard with Waitress in production or Flask dev server."""
    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "5000"))
    env = os.getenv("FLASK_ENV", "development").lower()

    if env == "production" or os.getenv("USE_WAITRESS", "true").lower() == "true":
        from waitress import serve

        threads = int(os.getenv("THREADS", "4"))
        print(f"InfraGuard running via Waitress on http://{host}:{port} (env={env})")
        serve(app, host=host, port=port, threads=threads)
    else:
        print(f"InfraGuard running via Flask dev server on http://{host}:{port}")
        app.run(host=host, port=port, debug=True)


if __name__ == "__main__":
    main()
