# ProdPilot (PM Dashboard)

A lightweight product operations dashboard for collecting, visualizing and managing product work items, data sources, and telemetry EventSpecs.

This repository contains a small web UI and a Python server component used by the UI for AI/chat-related features and data downloads.

## Contents

- `index.html` — Front-end UI entrypoint
- `script.js` — Front-end JavaScript logic and UI behavior
- `styles.css` — Front-end styles
- `server.py` — Minimal Python server used by the UI (chat/AI/data endpoints)
- `requirements.txt` — Python dependencies for the server
- `data_sources/` — CSVs and uploaded data used by the app
- `downloadable/` — Generated query results / exports

## Quick start

Prerequisites:

- Python 3.8+ (recommended)
- A POSIX shell (macOS `zsh` example below)

1. Create and activate a virtual environment:

```sh
python3 -m venv venv
source venv/bin/activate
```

2. Install dependencies:

```sh
pip install -r requirements.txt
```

3. Run the server (if you want the back-end features such as chat/API):

```sh
python server.py
```

4. Open the UI:

- Either open `index.html` in your browser directly, or if `server.py` serves the UI, open the address printed by the server (commonly http://localhost:6001/ or similar).

## Data files

- Put input CSVs in `data_sources/`.
- Generated CSVs and exports appear in `downloadable/`.

## Notes

- The front-end expects certain API endpoints from `server.py` (for chat, downloads and view endpoints). If you modify `server.py`, keep routes consistent with the fetch calls in `script.js`.
- This README replaces the old server readme; that file has been removed to avoid duplication.

## Contributing

Small fixes and documentation updates are welcome. For larger changes, please open an issue describing the change first.

## License

This repository currently has no license file. Add a `LICENSE` file if you intend to open-source it.
