# EMG Flow (Ganglion) — Teachable Machine style

Flow-based EMG classifier using **OpenBCI Ganglion** (via **BrainFlow**) + a **React Flow** UI.

## What you can do

- Pick a streaming board (Synthetic or Ganglion)
- Start streaming to the backend
- Take labeled “snaps” (fixed windows of EMG)
- Train a quick baseline classifier
- Get live predictions pushed over WebSocket

## Repo layout

- `backend/`: FastAPI + BrainFlow streaming + dataset + model
- `frontend/`: React + React Flow flow-based UI

## Run it (local dev)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# optional: cp .env.example .env and tweak
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open the UI on `http://localhost:5173`. The frontend proxies `/api/*` to `http://127.0.0.1:8000`.

## Backend API (high level)

- **Devices**
  - `GET /api/devices`
  - `POST /api/connect`
  - `POST /api/disconnect`
  - `GET /api/status`
- **Stream**
  - `POST /api/stream/start` (sets window + publish interval, starts BrainFlow stream, starts WS publishing)
  - `POST /api/stream/stop`
  - `WS /api/ws/emg` (pushes `{window, features, prediction}`)
- **Dataset**
  - `POST /api/dataset/snapshot` (label + current window)
  - `GET /api/dataset/summary`
  - `POST /api/dataset/clear`
- **Model**
  - `POST /api/model/train`
  - `GET /api/model/status`
  - `POST /api/model/predict_current`

Artifacts:

- Dataset saved to `backend/data/dataset_snapshots.npz`
- Model saved to `backend/models/emg_classifier.joblib`

## How to get EMG data from Ganglion (practical guide)

### Hardware setup (typical)

- **Electrodes**: 3 per muscle group (2 measurement + 1 reference)
- **Placement**:
  - Put the two measurement electrodes along the muscle belly (aligned with fibers)
  - Put reference on a bony/less active spot (e.g. elbow/wrist area)
- **Skin prep**: clean skin; consistent placement matters more than “perfect”

### Ganglion streaming

This backend uses **BrainFlow**.

- Install dependencies in `backend/requirements.txt`
- On macOS, BLE connectivity can be sensitive:
  - Keep the Ganglion close
  - Avoid multiple BLE apps connected simultaneously

In the UI, you can start with **Synthetic Board** to validate your whole flow.

For real Ganglion, you may need to provide connection parameters:

- **Ganglion BLE**:
  - On **macOS**, BrainFlow typically requires the **USB dongle serial port** (recommended). This will look like:
    - `/dev/cu.usbserial-*` or `/dev/tty.usbserial-*`
  - In the UI: select **OpenBCI Ganglion (BLE)** → open “Connection params” → **Refresh ports** → pick the dongle port → Connect.
  - Optionally, you can use **BLE scan** to discover nearby BLE devices and fill a MAC/address field, but the dongle port is the most reliable on macOS.

- **MAC address** (BLE address; availability depends on platform/BrainFlow transport) or
- **IP** (WiFi shield)

Those can be entered in the Device node.

## How to collect training data (recommended protocol)

Classification works best if each class is **repeatable** and you record multiple trials.

### Example classes

- `rest`
- `fist`
- `wrist_flex`
- `wrist_extend`

### Collection routine

- Start stream
- For each label:
  - Do the gesture for ~2–3 seconds
  - Click **Snap** 10–30 times while holding the gesture (try to keep muscle activation steady)
  - Relax between gestures

Tips:

- Keep the same arm position and electrode placement during one session.
- If performance drops, collect more `rest` and the confusing class.

## Model: what it does right now

The baseline model is intentionally simple and trains fast:

- **Features per channel**: MAV, RMS, VAR, WL, ZC, SSC
- **Classifier**: Logistic Regression (with standardization)

This is good enough to validate end-to-end UX. Later upgrades (easy next steps):

- Add per-channel notch filter (50/60 Hz) depending on your mains
- Add more features (AR coefficients, frequency-domain)
- Switch to a small 1D CNN once you have more data

## End-to-end workflow in the UI

1. **Device**: pick board → Connect
2. **Stream**: Start (choose window size + publish interval)
3. **Collect**: set label → Snap repeatedly
4. **Train**: Train now
5. **Predict**: watch live predictions (WS) and/or use “Predict current”

