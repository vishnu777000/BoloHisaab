package middleware

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ctxKey string

const UserIDKey ctxKey = "user_id"
const UserRoleKey ctxKey = "user_role"

func WriteJSON(w http.ResponseWriter, status int, payload interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func WriteSuccess(w http.ResponseWriter, status int, data interface{}, message ...string) {
	resp := map[string]interface{}{
		"success": true,
		"data":    data,
	}
	if len(message) > 0 && message[0] != "" {
		resp["message"] = message[0]
	}
	WriteJSON(w, status, resp)
}

func WriteError(w http.ResponseWriter, status int, msg string) {
	WriteJSON(w, status, map[string]interface{}{
		"success": false,
		"message": msg,
	})
}

func StructuredLogger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rw := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rw, r)
		slog.Info("http_request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rw.status,
			"duration_ms", time.Since(start).Milliseconds(),
		)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

func AuthJWT(secret string, pool *pgxpool.Pool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if !strings.HasPrefix(authHeader, "Bearer ") {
				WriteError(w, http.StatusUnauthorized, "Missing or invalid authorization token")
				return
			}
			tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
			token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
				if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
					return nil, jwt.ErrSignatureInvalid
				}
				return []byte(secret), nil
			})
			if err != nil || !token.Valid {
				WriteError(w, http.StatusUnauthorized, "Invalid or expired token")
				return
			}
			claims, ok := token.Claims.(jwt.MapClaims)
			if !ok {
				WriteError(w, http.StatusUnauthorized, "Invalid token claims")
				return
			}
			userID, _ := claims["user_id"].(string)
			if userID == "" {
				WriteError(w, http.StatusUnauthorized, "Invalid token subject")
				return
			}

			// Verify active user and authoritative role from PostgreSQL
			var role string
			if err := pool.QueryRow(r.Context(), `SELECT role FROM users WHERE id = $1 AND is_active = TRUE`, userID).Scan(&role); err != nil {
				WriteError(w, http.StatusUnauthorized, "User account inactive or not found")
				return
			}

			ctx := context.WithValue(r.Context(), UserIDKey, userID)
			ctx = context.WithValue(ctx, UserRoleKey, role)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func GetUserID(r *http.Request) string {
	id, _ := r.Context().Value(UserIDKey).(string)
	return id
}

func GetUserRole(r *http.Request) string {
	role, _ := r.Context().Value(UserRoleKey).(string)
	return role
}

func RequireRole(allowed ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			role := GetUserRole(r)
			for _, a := range allowed {
				if role == a {
					next.ServeHTTP(w, r)
					return
				}
			}
			WriteError(w, http.StatusForbidden, "You do not have permission for this action")
		})
	}
}

// Simple token-bucket rate limiter per IP
type RateLimiter struct {
	mu      sync.Mutex
	clients map[string]*bucket
	rps     int
}

type bucket struct {
	tokens    float64
	lastCheck time.Time
}

func NewRateLimiter(rps int) *RateLimiter {
	return &RateLimiter{
		clients: make(map[string]*bucket),
		rps:     rps,
	}
}

func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := r.RemoteAddr
		now := time.Now()

		rl.mu.Lock()
		b, ok := rl.clients[ip]
		if !ok {
			b = &bucket{tokens: float64(rl.rps * 2), lastCheck: now}
			rl.clients[ip] = b
		}
		elapsed := now.Sub(b.lastCheck).Seconds()
		b.tokens += elapsed * float64(rl.rps)
		if b.tokens > float64(rl.rps*2) {
			b.tokens = float64(rl.rps * 2)
		}
		b.lastCheck = now
		if b.tokens < 1 {
			rl.mu.Unlock()
			WriteError(w, http.StatusTooManyRequests, "Rate limit exceeded. Please slow down.")
			return
		}
		b.tokens -= 1
		rl.mu.Unlock()

		next.ServeHTTP(w, r)
	})
}
