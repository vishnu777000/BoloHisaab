package repository

import (
	"context"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

type AdminRepository struct {
	Pool *pgxpool.Pool
}

// EnsureBootstrapSuperAdmin seeds an initial Super Admin only when ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD are provided.
func (r *AdminRepository) EnsureBootstrapSuperAdmin(ctx context.Context) error {
	email := strings.TrimSpace(os.Getenv("ADMIN_BOOTSTRAP_EMAIL"))
	pass := os.Getenv("ADMIN_BOOTSTRAP_PASSWORD")
	if email == "" || len(pass) < 8 {
		return nil
	}
	var count int64
	if err := r.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM admin_users WHERE email = $1`, email).Scan(&count); err != nil || count > 0 {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(pass), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	_, err = r.Pool.Exec(ctx, `
		INSERT INTO admin_users (name, email, password_hash, role, is_active)
		VALUES ('Super Admin', $1, $2, 'super_admin', TRUE)
		ON CONFLICT (email) DO NOTHING
	`, email, string(hash))
	return err
}

// LogAction records an administrative event without storing PII such as deleted phone numbers or emails.
func (r *AdminRepository) LogAction(ctx context.Context, adminID, actionType, targetType, targetID, reason, result string) {
	var aid *string
	if adminID != "" {
		aid = &adminID
	}
	_, _ = r.Pool.Exec(ctx, `
		INSERT INTO admin_audit_logs (admin_id, action_type, target_type, target_id, reason, result)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, aid, actionType, targetType, targetID, reason, result)
}

func (r *AdminRepository) CreateAdminSession(ctx context.Context, adminID, ua string, ttl time.Duration) (string, error) {
	raw, err := GenerateOpaqueToken()
	if err != nil {
		return "", err
	}
	_, err = r.Pool.Exec(ctx, `
		INSERT INTO admin_sessions (admin_id, refresh_token_hash, user_agent, expires_at)
		VALUES ($1, $2, $3, $4)
	`, adminID, HashToken(raw), ua, time.Now().UTC().Add(ttl))
	if err != nil {
		return "", err
	}
	return raw, nil
}

func (r *AdminRepository) RotateAdminSession(ctx context.Context, rawToken, ua string, ttl time.Duration) (string, string, error) {
	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return "", "", err
	}
	defer tx.Rollback(ctx)

	var sid, adminID string
	var exp time.Time
	var rev *time.Time
	err = tx.QueryRow(ctx, `
		SELECT s.id, s.admin_id, s.expires_at, s.revoked_at
		FROM admin_sessions s
		JOIN admin_users a ON a.id = s.admin_id
		WHERE s.refresh_token_hash = $1 AND a.is_active = TRUE
	`, HashToken(rawToken)).Scan(&sid, &adminID, &exp, &rev)
	if err != nil || rev != nil || time.Now().UTC().After(exp) {
		return "", "", fmt.Errorf("invalid or expired admin refresh token")
	}
	if _, err := tx.Exec(ctx, `UPDATE admin_sessions SET revoked_at = NOW() WHERE id = $1`, sid); err != nil {
		return "", "", err
	}
	nextRaw, err := GenerateOpaqueToken()
	if err != nil {
		return "", "", err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO admin_sessions (admin_id, refresh_token_hash, user_agent, expires_at)
		VALUES ($1, $2, $3, $4)
	`, adminID, HashToken(nextRaw), ua, time.Now().UTC().Add(ttl)); err != nil {
		return "", "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", "", err
	}
	return adminID, nextRaw, nil
}

func (r *AdminRepository) RevokeAdminSessions(ctx context.Context, adminID string) {
	_, _ = r.Pool.Exec(ctx, `UPDATE admin_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`, adminID)
}

// PermanentDeleteUser erases all PII for targetUserID inside a transaction while preserving anonymized financial ledger integrity.
func (r *AdminRepository) PermanentDeleteUser(ctx context.Context, superAdminID, targetUserID, reason string) (alreadyDeleted bool, err error) {
	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)

	var currentStatus, role string
	var isDemo bool
	err = tx.QueryRow(ctx, `
		SELECT account_status, role, COALESCE(phone = '9999999999', FALSE)
		FROM users WHERE id = $1
	`, targetUserID).Scan(&currentStatus, &role, &isDemo)
	if err != nil {
		return false, fmt.Errorf("user not found")
	}
	if role == "admin" || isDemo {
		return false, fmt.Errorf("protected system account cannot be permanently deleted")
	}
	if currentStatus == "deleted" {
		return true, nil
	}

	// 1. Revoke all active user sessions
	if _, err := tx.Exec(ctx, `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, targetUserID); err != nil {
		return false, err
	}

	// 2. Anonymize PII on users while retaining row for financial foreign keys
	anonPhone := "deleted_" + strings.ReplaceAll(targetUserID, "-", "")
	if len(anonPhone) > 39 {
		anonPhone = anonPhone[:39]
	}
	if _, err := tx.Exec(ctx, `
		UPDATE users
		SET name = 'Deleted User',
		    phone = $2,
		    email = NULL,
		    google_id = NULL,
		    password_hash = 'deleted',
		    pin_hash = '',
		    work_type = '',
		    location = '',
		    is_active = FALSE,
		    account_status = 'deleted',
		    deleted_at = NOW(),
		    updated_at = NOW()
		WHERE id = $1
	`, targetUserID, anonPhone); err != nil {
		return false, err
	}

	// 3. Remove or anonymize linked personal data while preserving financial history
	_, _ = tx.Exec(ctx, `UPDATE employers SET contact = '', location = '' WHERE user_id = $1`, targetUserID)
	_, _ = tx.Exec(ctx, `DELETE FROM worker_skills WHERE user_id = $1`, targetUserID)
	_, _ = tx.Exec(ctx, `DELETE FROM worker_consent_settings WHERE user_id = $1`, targetUserID)
	_, _ = tx.Exec(ctx, `UPDATE document_extractions SET raw_text = '[REDACTED]', employer_name = '' WHERE user_id = $1`, targetUserID)

	// 4. Record deletion request & zero-PII audit log
	if _, err := tx.Exec(ctx, `
		INSERT INTO account_deletion_requests (target_user_id, requested_by_admin_id, approved_by_super_admin_id, reason, status, executed_at)
		VALUES ($1, $2, $2, $3, 'completed', NOW())
	`, targetUserID, superAdminID, reason); err != nil {
		return false, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO admin_audit_logs (admin_id, action_type, target_type, target_id, reason, result)
		VALUES ($1, 'permanent_user_delete', 'user', $2, $3, 'success')
	`, superAdminID, targetUserID, reason); err != nil {
		return false, err
	}

	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return false, nil
}
