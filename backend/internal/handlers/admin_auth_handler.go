package handlers

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/bolohisaab/backend/internal/config"
	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/repository"
)

type AdminAuthHandler struct {
	Pool *pgxpool.Pool
	Cfg  *config.Config
	Repo *repository.AdminRepository
}

func (h *AdminAuthHandler) issueAdminToken(adminID, role string) (string, error) {
	claims := jwt.MapClaims{
		"admin_id":   adminID,
		"role":       role,
		"token_type": "admin",
		"exp":        time.Now().Add(4 * time.Hour).Unix(),
		"iat":        time.Now().Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(h.Cfg.JWTSecret))
}

func (h *AdminAuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Email) == "" || req.Password == "" {
		middleware.WriteError(w, http.StatusBadRequest, "email and password are required")
		return
	}
	email := strings.ToLower(strings.TrimSpace(req.Email))

	var id, name, hash, role string
	var isActive bool
	var failed int
	var lockedUntil *time.Time
	err := h.Pool.QueryRow(r.Context(), `
		SELECT id, name, password_hash, role, is_active, failed_attempts, locked_until
		FROM admin_users WHERE LOWER(email) = $1
	`, email).Scan(&id, &name, &hash, &role, &isActive, &failed, &lockedUntil)
	if err != nil || !isActive {
		h.Repo.LogAction(r.Context(), "", "admin_login", "admin_user", email, "unknown or inactive admin", "failed")
		middleware.WriteError(w, http.StatusUnauthorized, "Invalid admin credentials")
		return
	}
	if lockedUntil != nil && time.Now().UTC().Before(*lockedUntil) {
		middleware.WriteError(w, http.StatusTooManyRequests, "Admin account temporarily locked due to failed attempts")
		return
	}

	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.Password)) != nil {
		failed++
		if failed >= 5 {
			_, _ = h.Pool.Exec(r.Context(), `
				UPDATE admin_users SET failed_attempts = $2, locked_until = NOW() + INTERVAL '15 minutes' WHERE id = $1
			`, id, failed)
		} else {
			_, _ = h.Pool.Exec(r.Context(), `UPDATE admin_users SET failed_attempts = $2 WHERE id = $1`, id, failed)
		}
		h.Repo.LogAction(r.Context(), id, "admin_login", "admin_user", id, "bad password", "failed")
		middleware.WriteError(w, http.StatusUnauthorized, "Invalid admin credentials")
		return
	}

	_, _ = h.Pool.Exec(r.Context(), `
		UPDATE admin_users SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = $1
	`, id)

	token, err := h.issueAdminToken(id, role)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to sign admin token")
		return
	}
	refresh, _ := h.Repo.CreateAdminSession(r.Context(), id, r.UserAgent(), 7*24*time.Hour)
	h.Repo.LogAction(r.Context(), id, "admin_login", "admin_user", id, "", "success")

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"token":         token,
		"refresh_token": refresh,
		"admin": map[string]interface{}{
			"id":    id,
			"name":  name,
			"email": email,
			"role":  role,
		},
	}, "Admin login successful")
}

func (h *AdminAuthHandler) Refresh(w http.ResponseWriter, r *http.Request) {
	var req struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.RefreshToken) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "refresh_token is required")
		return
	}
	adminID, nextRefresh, err := h.Repo.RotateAdminSession(r.Context(), strings.TrimSpace(req.RefreshToken), r.UserAgent(), 7*24*time.Hour)
	if err != nil {
		middleware.WriteError(w, http.StatusUnauthorized, err.Error())
		return
	}
	var name, email, role string
	if err := h.Pool.QueryRow(r.Context(), `SELECT name, email, role FROM admin_users WHERE id = $1 AND is_active = TRUE`, adminID).Scan(&name, &email, &role); err != nil {
		middleware.WriteError(w, http.StatusUnauthorized, "Admin not found")
		return
	}
	token, err := h.issueAdminToken(adminID, role)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Token generation failed")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"token":         token,
		"refresh_token": nextRefresh,
		"admin": map[string]interface{}{
			"id":    adminID,
			"name":  name,
			"email": email,
			"role":  role,
		},
	})
}

func (h *AdminAuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	adminID := middleware.GetAdminID(r)
	h.Repo.RevokeAdminSessions(r.Context(), adminID)
	h.Repo.LogAction(r.Context(), adminID, "admin_logout", "admin_user", adminID, "", "success")
	middleware.WriteSuccess(w, http.StatusOK, map[string]bool{"logged_out": true})
}

func (h *AdminAuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	adminID := middleware.GetAdminID(r)
	var name, email, role string
	if err := h.Pool.QueryRow(r.Context(), `SELECT name, email, role FROM admin_users WHERE id = $1`, adminID).Scan(&name, &email, &role); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Admin not found")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"id":    adminID,
		"name":  name,
		"email": email,
		"role":  role,
	})
}
