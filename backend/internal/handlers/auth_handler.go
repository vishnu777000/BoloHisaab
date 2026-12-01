package handlers

import (
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/bolohisaab/backend/internal/config"
	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/models"
	"github.com/bolohisaab/backend/internal/repository"
	"github.com/bolohisaab/backend/internal/services"
)

type AuthHandler struct {
	Pool     *pgxpool.Pool
	Cfg      *config.Config
	AuthRepo *repository.AuthRepository
}

func (h *AuthHandler) issueToken(userID string) (string, error) {
	claims := jwt.MapClaims{
		"user_id": userID,
		"exp":     time.Now().Add(time.Duration(h.Cfg.JWTExpiryHours) * time.Hour).Unix(),
		"iat":     time.Now().Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(h.Cfg.JWTSecret))
}

func (h *AuthHandler) respondWithSession(w http.ResponseWriter, r *http.Request, status int, u models.User, msg string) {
	token, err := h.issueToken(u.ID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Token generation failed")
		return
	}
	payload := map[string]interface{}{
		"token": token,
		"user":  u,
	}
	if h.AuthRepo != nil {
		if rt, err := h.AuthRepo.CreateSession(r.Context(), u.ID, r.UserAgent(), 30*24*time.Hour); err == nil {
			payload["refresh_token"] = rt
		}
	}
	middleware.WriteSuccess(w, status, payload, msg)
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name              string `json:"name"`
		Phone             string `json:"phone"`
		Password          string `json:"password"`
		Role              string `json:"role"`
		PreferredLanguage string `json:"preferred_language"`
		WorkType          string `json:"work_type"`
		Location          string `json:"location"`
		DefaultDailyWage  int64  `json:"default_daily_wage"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	req.Phone = strings.TrimSpace(req.Phone)
	if req.Name == "" || len(req.Phone) < 10 || len(req.Password) < 6 {
		middleware.WriteError(w, http.StatusBadRequest, "Name, valid 10-digit phone, and password (min 6 chars) are required")
		return
	}
	if !isSupportedLanguage(req.PreferredLanguage) {
		req.PreferredLanguage = "te"
	}
	if req.Role != "worker" && req.Role != "contractor" && req.Role != "supervisor" {
		req.Role = "worker"
	}
	if req.DefaultDailyWage <= 0 {
		req.DefaultDailyWage = 600
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not secure password")
		return
	}

	var u models.User
	var prefsRaw []byte
	err = h.Pool.QueryRow(r.Context(), `
		INSERT INTO users (name, phone, password_hash, role, preferred_language, work_type, location, default_daily_wage)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, name, phone, COALESCE(email,''), role, preferred_language, COALESCE(work_type,''), COALESCE(location,''), default_daily_wage, (pin_hash != ''), notification_preferences, created_at
	`, req.Name, req.Phone, string(hash), req.Role, req.PreferredLanguage, req.WorkType, req.Location, req.DefaultDailyWage).
		Scan(&u.ID, &u.Name, &u.Phone, &u.Email, &u.Role, &u.PreferredLanguage, &u.WorkType, &u.Location, &u.DefaultDailyWage, &u.HasPIN, &prefsRaw, &u.CreatedAt)
	if err != nil {
		if strings.Contains(err.Error(), "duplicate") || strings.Contains(err.Error(), "unique") {
			middleware.WriteError(w, http.StatusConflict, "An account with this phone number already exists")
			return
		}
		middleware.WriteError(w, http.StatusInternalServerError, "Registration failed")
		return
	}
	_ = json.Unmarshal(prefsRaw, &u.NotificationPreferences)
	h.respondWithSession(w, r, http.StatusCreated, u, "Registration successful")
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Phone    string `json:"phone"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	var u models.User
	var hash string
	var prefsRaw []byte
	err := h.Pool.QueryRow(r.Context(), `
		SELECT id, name, phone, COALESCE(email,''), role, password_hash, preferred_language, COALESCE(work_type,''), COALESCE(location,''), default_daily_wage, (pin_hash != ''), notification_preferences, created_at
		FROM users WHERE phone = $1 AND is_active = TRUE
	`, strings.TrimSpace(req.Phone)).
		Scan(&u.ID, &u.Name, &u.Phone, &u.Email, &u.Role, &hash, &u.PreferredLanguage, &u.WorkType, &u.Location, &u.DefaultDailyWage, &u.HasPIN, &prefsRaw, &u.CreatedAt)
	if err != nil {
		middleware.WriteError(w, http.StatusUnauthorized, "Invalid phone number or password")
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.Password)); err != nil {
		middleware.WriteError(w, http.StatusUnauthorized, "Invalid phone number or password")
		return
	}
	_ = json.Unmarshal(prefsRaw, &u.NotificationPreferences)
	h.respondWithSession(w, r, http.StatusOK, u, "Login successful")
}

func (h *AuthHandler) DemoLogin(w http.ResponseWriter, r *http.Request) {
	userID, err := services.EnsureDemoUser(r.Context(), h.Pool)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not initialize demo user")
		return
	}
	u, err := h.fetchUser(r, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not load demo profile")
		return
	}
	h.respondWithSession(w, r, http.StatusOK, u, "Demo login successful")
}

func (h *AuthHandler) GoogleSignIn(w http.ResponseWriter, r *http.Request) {
	var req struct {
		IDToken     string `json:"id_token"`
		AccessToken string `json:"access_token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || (strings.TrimSpace(req.IDToken) == "" && strings.TrimSpace(req.AccessToken) == "") {
		middleware.WriteError(w, http.StatusBadRequest, "Google id_token or access_token is required")
		return
	}

	client := &http.Client{Timeout: 10 * time.Second}
	var info struct {
		Sub   string `json:"sub"`
		Email string `json:"email"`
		Name  string `json:"name"`
		Aud   string `json:"aud"`
	}

	if idTok := strings.TrimSpace(req.IDToken); idTok != "" {
		verifyURL := "https://oauth2.googleapis.com/tokeninfo?id_token=" + url.QueryEscape(idTok)
		resp, err := client.Get(verifyURL)
		if err != nil || resp.StatusCode != http.StatusOK {
			middleware.WriteError(w, http.StatusUnauthorized, "Invalid Google ID token")
			return
		}
		defer resp.Body.Close()
		if err := json.NewDecoder(resp.Body).Decode(&info); err != nil || info.Sub == "" {
			middleware.WriteError(w, http.StatusUnauthorized, "Could not verify Google account")
			return
		}
		if expectedAud := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")); expectedAud != "" && info.Aud != expectedAud {
			middleware.WriteError(w, http.StatusUnauthorized, "Google token audience mismatch")
			return
		}
	} else {
		userInfoReq, _ := http.NewRequest(http.MethodGet, "https://www.googleapis.com/oauth2/v3/userinfo", nil)
		userInfoReq.Header.Set("Authorization", "Bearer "+strings.TrimSpace(req.AccessToken))
		resp, err := client.Do(userInfoReq)
		if err != nil || resp.StatusCode != http.StatusOK {
			middleware.WriteError(w, http.StatusUnauthorized, "Invalid Google access token")
			return
		}
		defer resp.Body.Close()
		if err := json.NewDecoder(resp.Body).Decode(&info); err != nil || info.Sub == "" {
			middleware.WriteError(w, http.StatusUnauthorized, "Could not verify Google account")
			return
		}
	}

	name := strings.TrimSpace(info.Name)
	if name == "" {
		name = "Worker"
	}

	var userID string
	err := h.Pool.QueryRow(r.Context(), `SELECT id FROM users WHERE google_id = $1 AND is_active = TRUE`, info.Sub).Scan(&userID)
	if err != nil {
		// Create new worker account linked to Google
		placeholderPhone := "google_" + info.Sub
		if len(placeholderPhone) > 39 {
			placeholderPhone = placeholderPhone[:39]
		}
		err = h.Pool.QueryRow(r.Context(), `
			INSERT INTO users (name, phone, email, google_id, password_hash, preferred_language, default_daily_wage)
			VALUES ($1, $2, $3, $4, 'google_oauth', 'te', 600)
			ON CONFLICT (google_id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email
			RETURNING id
		`, name, placeholderPhone, info.Email, info.Sub).Scan(&userID)
		if err != nil {
			middleware.WriteError(w, http.StatusInternalServerError, "Could not create Google user")
			return
		}
	}

	u, err := h.fetchUser(r, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not load user profile")
		return
	}
	h.respondWithSession(w, r, http.StatusOK, u, "Google sign-in successful")
}

func (h *AuthHandler) GetProfile(w http.ResponseWriter, r *http.Request) {
	u, err := h.fetchUser(r, middleware.GetUserID(r))
	if err != nil {
		middleware.WriteError(w, http.StatusNotFound, "User not found")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, u)
}

func (h *AuthHandler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Name             *string `json:"name"`
		WorkType         *string `json:"work_type"`
		Location         *string `json:"location"`
		DefaultDailyWage *int64  `json:"default_daily_wage"`
		PreferredLang    *string `json:"preferred_language"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	_, err := h.Pool.Exec(r.Context(), `
		UPDATE users SET
			name = COALESCE($2, name),
			work_type = COALESCE($3, work_type),
			location = COALESCE($4, location),
			default_daily_wage = COALESCE($5, default_daily_wage),
			preferred_language = COALESCE($6, preferred_language),
			updated_at = NOW()
		WHERE id = $1
	`, userID, req.Name, req.WorkType, req.Location, req.DefaultDailyWage, req.PreferredLang)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not update profile")
		return
	}
	u, _ := h.fetchUser(r, userID)
	middleware.WriteSuccess(w, http.StatusOK, u, "Profile updated")
}

func isSupportedLanguage(lang string) bool {
	switch lang {
	case "en", "hi", "te", "ta", "kn", "mr", "bn", "gu", "ml":
		return true
	default:
		return false
	}
}

func (h *AuthHandler) UpdateLanguage(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		PreferredLanguage string `json:"preferred_language"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !isSupportedLanguage(req.PreferredLanguage) {
		middleware.WriteError(w, http.StatusBadRequest, "Unsupported language code")
		return
	}
	_, err := h.Pool.Exec(r.Context(), `UPDATE users SET preferred_language = $2, updated_at = NOW() WHERE id = $1`, userID, req.PreferredLanguage)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update language")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"preferred_language": req.PreferredLanguage})
}

func (h *AuthHandler) UpdateRole(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Role string `json:"role"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil ||
		(req.Role != "worker" && req.Role != "contractor" && req.Role != "supervisor") {
		middleware.WriteError(w, http.StatusBadRequest, "Role must be worker, contractor, or supervisor")
		return
	}
	_, err := h.Pool.Exec(r.Context(), `UPDATE users SET role = $2, updated_at = NOW() WHERE id = $1`, userID, req.Role)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update role")
		return
	}
	u, _ := h.fetchUser(r, userID)
	middleware.WriteSuccess(w, http.StatusOK, u, "Role updated")
}

func (h *AuthHandler) SetPIN(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		PIN string `json:"pin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(strings.TrimSpace(req.PIN)) != 4 {
		middleware.WriteError(w, http.StatusBadRequest, "4-digit PIN is required")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(strings.TrimSpace(req.PIN)), bcrypt.DefaultCost)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not secure PIN")
		return
	}
	_, err = h.Pool.Exec(r.Context(), `UPDATE users SET pin_hash = $2, updated_at = NOW() WHERE id = $1`, userID, string(hash))
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to save PIN")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]bool{"has_pin": true}, "Quick PIN set")
}

func (h *AuthHandler) LoginWithPIN(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Phone string `json:"phone"`
		PIN   string `json:"pin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(strings.TrimSpace(req.PIN)) != 4 {
		middleware.WriteError(w, http.StatusBadRequest, "Phone and 4-digit PIN required")
		return
	}
	var userID, pinHash string
	err := h.Pool.QueryRow(r.Context(), `SELECT id, COALESCE(pin_hash,'') FROM users WHERE phone = $1 AND is_active = TRUE`, strings.TrimSpace(req.Phone)).Scan(&userID, &pinHash)
	if err != nil || pinHash == "" || bcrypt.CompareHashAndPassword([]byte(pinHash), []byte(strings.TrimSpace(req.PIN))) != nil {
		middleware.WriteError(w, http.StatusUnauthorized, "Invalid phone or PIN")
		return
	}
	u, err := h.fetchUser(r, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not load user")
		return
	}
	h.respondWithSession(w, r, http.StatusOK, u, "PIN login successful")
}

func (h *AuthHandler) RefreshToken(w http.ResponseWriter, r *http.Request) {
	if h.AuthRepo == nil {
		middleware.WriteError(w, http.StatusServiceUnavailable, "Session store unavailable")
		return
	}
	var req struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.RefreshToken) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "refresh_token is required")
		return
	}
	userID, nextRefresh, err := h.AuthRepo.RotateSession(r.Context(), strings.TrimSpace(req.RefreshToken), r.UserAgent(), 30*24*time.Hour)
	if err != nil {
		middleware.WriteError(w, http.StatusUnauthorized, err.Error())
		return
	}
	token, err := h.issueToken(userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Token generation failed")
		return
	}
	u, err := h.fetchUser(r, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusUnauthorized, "User not found")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"token":         token,
		"refresh_token": nextRefresh,
		"user":          u,
	}, "Token refreshed")
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	if h.AuthRepo != nil {
		_ = h.AuthRepo.RevokeAllUserSessions(r.Context(), middleware.GetUserID(r))
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]bool{"logged_out": true})
}

func (h *AuthHandler) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	if h.AuthRepo == nil {
		middleware.WriteError(w, http.StatusServiceUnavailable, "Session store unavailable")
		return
	}
	if err := h.AuthRepo.DeactivateAccount(r.Context(), middleware.GetUserID(r)); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not deactivate account")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]bool{"deleted": true}, "Account deactivated")
}

func (h *AuthHandler) ExportMyData(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	u, err := h.fetchUser(r, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusNotFound, "User not found")
		return
	}
	var workCount, payCount, advCount, attCount int64
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM work_entries WHERE user_id = $1 AND is_deleted = FALSE`, userID).Scan(&workCount)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM payments WHERE user_id = $1`, userID).Scan(&payCount)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM advances WHERE user_id = $1`, userID).Scan(&advCount)
	_ = h.Pool.QueryRow(r.Context(), `SELECT COUNT(*) FROM worker_attendance_logs WHERE user_id = $1`, userID).Scan(&attCount)

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"exported_at": time.Now().UTC().Format(time.RFC3339),
		"profile":     u,
		"counts": map[string]int64{
			"work_entries":    workCount,
			"payments":        payCount,
			"advances":        advCount,
			"attendance_logs": attCount,
		},
	})
}

func (h *AuthHandler) fetchUser(r *http.Request, userID string) (models.User, error) {
	var u models.User
	var prefsRaw []byte
	err := h.Pool.QueryRow(r.Context(), `
		SELECT id, name, phone, COALESCE(email,''), role, preferred_language, COALESCE(work_type,''), COALESCE(location,''), default_daily_wage, (pin_hash != ''), notification_preferences, created_at
		FROM users WHERE id = $1
	`, userID).Scan(&u.ID, &u.Name, &u.Phone, &u.Email, &u.Role, &u.PreferredLanguage, &u.WorkType, &u.Location, &u.DefaultDailyWage, &u.HasPIN, &prefsRaw, &u.CreatedAt)
	if err == nil {
		_ = json.Unmarshal(prefsRaw, &u.NotificationPreferences)
	}
	return u, err
}
