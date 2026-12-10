"""Run the built dashboard and API on Windows loopback."""

import socket
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

import uvicorn


def main():
    dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if not (dist / "index.html").is_file():
        raise SystemExit("Build the frontend before launching NETRADAR.")

    handler = partial(SimpleHTTPRequestHandler, directory=str(dist))
    # Bind both ports before app startup so a conflict cannot touch history.
    try:
        with socket.socket() as api_socket, ThreadingHTTPServer(
            ("127.0.0.1", 5173), handler
        ) as dashboard:
            api_socket.bind(("127.0.0.1", 8000))
            thread = Thread(target=dashboard.serve_forever, daemon=True)
            thread.start()
            print("NETRADAR dashboard: http://127.0.0.1:5173", flush=True)
            try:
                server = uvicorn.Server(
                    uvicorn.Config("app.main:app", host="127.0.0.1", port=8000)
                )
                server.run(sockets=[api_socket])
                if not server.started:
                    raise SystemExit("The NETRADAR API failed during startup.")
            finally:
                dashboard.shutdown()
                thread.join()
    except OSError as exc:
        raise SystemExit(f"Cannot start NETRADAR on loopback ports 5173 and 8000: {exc}") from exc


if __name__ == "__main__":
    main()
