# BoloHisaab — Your Work. Your Wages. Your Voice.

BoloHisaab is a multilingual (**English, Hindi, Telugu, Tamil, Kannada, Marathi, Bengali, Gujarati, Malayalam**), voice-first work, wage, and khata management platform built for India's informal workforce, contractors, and site supervisors.

---

## Project Structure

```text
BoloHisaab/
├── backend/            # Go API server (Chi, pgx/v5, JWT, voice parser, migrations)
├── mobile/             # Flutter app (Android, Web, Desktop) + Docker web build
├── .env.example        # Optional environment variables template (no secrets required)
├── docker-compose.yml  # One-command startup (PostgreSQL + Go API + App Web UI)
└── render.yaml         # Render cloud deployment blueprint for backend + Postgres
```

---

## 1. Quick Start with Docker (Recommended for Beginners)

No `.env` file or API keys are required. Everything runs with built-in defaults:

```bash
docker compose up --build
```

Once running:
- **Open the App:** [http://localhost:3000](http://localhost:3000)
- **Backend API Health:** [http://localhost:8080/api/health](http://localhost:8080/api/health)
- **PostgreSQL:** `localhost:5432` (migrations in `backend/migrations/` run automatically)

To stop everything:
```bash
docker compose down
```

---

## 2. Demo Login (No Setup Needed)

On the **Welcome** or **Login** screen, tap **Try Demo Mode** / **Explore Demo Mode**, or sign in manually:

| Field | Value |
| :--- | :--- |
| **Phone** | `9999999999` |
| **Password** | `demo1234` |

Demo mode comes pre-loaded with sample work entries, partial payments, advances, and notifications. You can reset demo data anytime from **Profile → Reset Demo Data**.

---

## 3. Running the Flutter App Locally

Make sure [Flutter](https://docs.flutter.dev/get-started/install) is installed and the backend is running (`docker compose up postgres backend` or local Go server):

```bash
cd mobile
flutter pub get
flutter run
```

- **Android Emulator:** Connects automatically to `http://10.0.2.2:8080/api`.
- **Web / Desktop / iOS:** Connects automatically to `http://localhost:8080/api`.
- **Custom / Deployed Backend URL:**
  ```bash
  flutter run --dart-define=API_URL=https://your-backend-url.onrender.com/api
  ```

### Build Android Release APK

```bash
cd mobile
flutter build apk --release \
  --dart-define=API_URL=https://your-backend-url.onrender.com/api \
  --dart-define=ENABLE_DEMO=false
```

---

## 4. Environment Variables (Optional)

See [`.env.example`](.env.example) for all available options. The app starts without a `.env` file:
- **`GEMINI_API_KEY`** *(optional)*: Enhances natural-language voice parsing. If left empty, BoloHisaab automatically uses its built-in deterministic parser for all 9 supported Indian languages.
- **`GOOGLE_CLIENT_ID`** *(optional)*: Enables Google Sign-In. If not set, tapping **Continue with Google** shows a friendly `"key not set"` notice and users can sign in with Mobile/PIN or Demo Mode.

> **Security Note:** Never commit `.env`, `*.jks`, or `key.properties` files. They are excluded in `.gitignore`.

---

## 5. Running Tests

```bash
# Go backend tests
cd backend
go test -mod=vendor -v ./...

# Flutter static analysis & unit/widget tests
cd mobile
flutter analyze --no-pub
flutter test --no-pub
```
