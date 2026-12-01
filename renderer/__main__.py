"""``python -m renderer`` -> uvicorn on CINEMA_HOST:CINEMA_PORT."""

from __future__ import annotations

from .config import Settings


def main() -> None:
    import uvicorn

    settings = Settings.from_env()
    uvicorn.run(
        "renderer.app:app",
        host=settings.host,
        port=settings.port,
        workers=1,
        log_level="info",
    )


if __name__ == "__main__":
    main()
