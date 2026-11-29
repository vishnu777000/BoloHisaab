# BoloHisaab — Your Work. Your Wages. Your Voice.

BoloHisaab is a multilingual (Telugu, Hindi, English), voice-first personal work and wage management platform built for India's informal workforce.

## Architecture

- **Mobile (`mobile/`)**: Flutter (Material 3), Riverpod, GoRouter (5-tab `StatefulShellRoute`), Dio, SQLite (`sqflite`) offline-first sync queue, `flutter_secure_storage`, `speech_to_text`, `flutter_tts`, `fl_chart`.
- **Backend (`backend/`)**: Go (Chi router), PostgreSQL (`pgx/v5`), JWT authentication, structured JSON logging (`slog`), per-IP rate limiting, Gemini API + deterministic multilingual fallback parser.
- **Database (`backend/migrations/001_init.sql`)**: PostgreSQL schema with `users`, `employers`, `work_entries`, `payments`, `payment_allocations`, `advances`, `acknowledgements`, `audit_logs`, `voice_sessions`, and `notifications`.
- **Deployment**: `Dockerfile` + `docker-compose.yml`.

## Quick Start (Docker Compose)

```bash
docker compose up --build
```
This starts PostgreSQL on port `5432` (automatically applying `001_init.sql`) and the Go API on `http://localhost:8080`.

## Running the Flutter Mobile App

```bash
cd mobile
flutter pub get
flutter run
```
- Android emulator connects automatically to `http://10.0.2.2:8080/api`.
- Desktop/Web/iOS connects to `http://localhost:8080/api`.
- Override anytime with `--dart-define=API_URL=https://your-api.onrender.com/api`.

## Demo Account
Tap **Try Demo Mode (Ramesh)** on the Welcome or Login screen, or sign in with:
- **Phone**: `9999999999`
- **Password**: `demo1234`
- Includes Monday (`₹600` agreed, `₹400` received, `₹200` pending), Tuesday (`₹600` agreed, `₹600` received, `₹0` pending), Wednesday (`₹600` agreed, `₹0` received, `₹600` pending), plus prior-week entries, advances, acknowledgements, and notifications. Reset anytime via **Profile → Reset Demo Data** (`POST /api/demo/reset`).

## Testing

```bash
# Go backend unit tests
cd backend && go test -v ./...

# Flutter static analysis & unit/widget tests
cd mobile && flutter analyze --no-pub && flutter test --no-pub
```
