package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const AdminIDKey ctxKey = "admin_id"
const AdminRoleKey ctxKey = "admin_role"

// AdminAuthJWT validates dedicated admin JWTs (token_type == "admin") against admin_users.
func AdminAuthJWT(secret string, pool *pgxpool.Pool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if !strings.HasPrefix(authHeader, "Bearer ") {
				WriteError(w, http.StatusUnauthorized, "Missing admin authorization token")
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
				WriteError(w, http.StatusUnauthorized, "Invalid or expired admin token")
				return
			}
			claims, ok := token.Claims.(jwt.MapClaims)
			if !ok || claims["token_type"] != "admin" {
				WriteError(w, http.StatusUnauthorized, "Invalid admin token scope")
				return
			}
			adminID, _ := claims["admin_id"].(string)
			if adminID == "" {
				WriteError(w, http.StatusUnauthorized, "Invalid admin subject")
				return
			}

			var role string
			if err := pool.QueryRow(r.Context(), `
				SELECT role FROM admin_users WHERE id = $1 AND is_active = TRUE
			`, adminID).Scan(&role); err != nil {
				WriteError(w, http.StatusUnauthorized, "Admin account inactive or not found")
				return
			}

			ctx := context.WithValue(r.Context(), AdminIDKey, adminID)
			ctx = context.WithValue(ctx, AdminRoleKey, role)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func GetAdminID(r *http.Request) string {
	id, _ := r.Context().Value(AdminIDKey).(string)
	return id
}

func GetAdminRole(r *http.Request) string {
	role, _ := r.Context().Value(AdminRoleKey).(string)
	return role
}

func RequireAdminRole(allowed ...string) func(http.Handler) http.Handler {
	set := make(map[string]bool, len(allowed))
	for _, r := range allowed {
		set[r] = true
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			role := GetAdminRole(r)
			if !set[role] {
				WriteError(w, http.StatusForbidden, "Insufficient admin permissions")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
