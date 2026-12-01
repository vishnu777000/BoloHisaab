package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRequireAdminRole(t *testing.T) {
	okHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	})

	t.Run("super_admin allowed for permanent delete", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/admin/users/123", nil)
		req = req.WithContext(context.WithValue(req.Context(), AdminRoleKey, "super_admin"))
		rr := httptest.NewRecorder()
		RequireAdminRole("super_admin")(okHandler).ServeHTTP(rr, req)
		if rr.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", rr.Code)
		}
	})

	t.Run("ordinary admin blocked from permanent delete", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/api/admin/users/123", nil)
		req = req.WithContext(context.WithValue(req.Context(), AdminRoleKey, "admin"))
		rr := httptest.NewRecorder()
		RequireAdminRole("super_admin")(okHandler).ServeHTTP(rr, req)
		if rr.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", rr.Code)
		}
	})

	t.Run("read_only_admin blocked from mutations", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPatch, "/api/admin/users/123/status", nil)
		req = req.WithContext(context.WithValue(req.Context(), AdminRoleKey, "read_only_admin"))
		rr := httptest.NewRecorder()
		RequireAdminRole("super_admin", "admin")(okHandler).ServeHTTP(rr, req)
		if rr.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", rr.Code)
		}
	})
}
