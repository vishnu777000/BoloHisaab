package config

import (
	"log"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port               string
	Env                string
	DatabaseURL        string
	JWTSecret          string
	JWTExpiryHours     int
	CORSAllowedOrigins []string
	GeminiAPIKey       string
	GeminiModel        string
	RateLimitRPS       int
	EnableDemoMode     bool
}

func Load() *Config {
	_ = godotenv.Load()

	env := getEnv("ENV", "development")
	jwtSecret := os.Getenv("JWT_SECRET")
	dbURL := os.Getenv("DATABASE_URL")

	if env == "production" {
		if len(jwtSecret) < 16 {
			log.Fatal("FATAL: JWT_SECRET must be set (min 16 chars) when ENV=production")
		}
		if dbURL == "" {
			log.Fatal("FATAL: DATABASE_URL must be set when ENV=production")
		}
	} else {
		if jwtSecret == "" {
			jwtSecret = "bolohisaab-dev-jwt-secret-key-2026"
		}
		if dbURL == "" {
			dbURL = "postgres://bolohisaab:bolohisaab_secret@localhost:5432/bolohisaab?sslmode=disable"
		}
	}

	enableDemo := env != "production" || os.Getenv("ENABLE_DEMO_MODE") == "true"

	expiry, err := strconv.Atoi(getEnv("JWT_EXPIRY_HOURS", "168"))
	if err != nil || expiry <= 0 {
		expiry = 168
	}
	rps, err := strconv.Atoi(getEnv("RATE_LIMIT_RPS", "20"))
	if err != nil || rps <= 0 {
		rps = 20
	}

	originsRaw := getEnv("CORS_ALLOWED_ORIGINS", "*")
	var origins []string
	for _, o := range strings.Split(originsRaw, ",") {
		if trimmed := strings.TrimSpace(o); trimmed != "" {
			origins = append(origins, trimmed)
		}
	}

	return &Config{
		Port:               getEnv("PORT", "8080"),
		Env:                env,
		DatabaseURL:        dbURL,
		JWTSecret:          jwtSecret,
		JWTExpiryHours:     expiry,
		CORSAllowedOrigins: origins,
		GeminiAPIKey:       os.Getenv("GEMINI_API_KEY"),
		GeminiModel:        getEnv("GEMINI_MODEL", "gemini-2.0-flash"),
		RateLimitRPS:       rps,
		EnableDemoMode:     enableDemo,
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
