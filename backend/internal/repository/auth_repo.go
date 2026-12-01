package repository

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type AuthRepository struct {
	Pool *pgxpool.Pool
}

func HashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func GenerateOpaqueToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// CreateSession stores a hashed refresh token for a user and returns the raw opaque token.
func (r *AuthRepository) CreateSession(ctx context.Context, userID, deviceInfo string, ttl time.Duration) (string, error) {
	raw, err := GenerateOpaqueToken()
	if err != nil {
		return "", err
	}
	hash := HashToken(raw)
	_, err = r.Pool.Exec(ctx, `
		INSERT INTO user_sessions (user_id, refresh_token_hash, device_info, expires_at)
		VALUES ($1, $2, $3, $4)
	`, userID, hash, deviceInfo, time.Now().UTC().Add(ttl))
	if err != nil {
		return "", err
	}
	return raw, nil
}

// RotateSession validates an active refresh token, revokes it, and issues a replacement inside a transaction.
func (r *AuthRepository) RotateSession(ctx context.Context, rawToken, deviceInfo string, ttl time.Duration) (string, string, error) {
	hash := HashToken(rawToken)
	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return "", "", err
	}
	defer tx.Rollback(ctx)

	var sessionID, userID string
	var expiresAt time.Time
	var revokedAt *time.Time
	err = tx.QueryRow(ctx, `
		SELECT s.id, s.user_id, s.expires_at, s.revoked_at
		FROM user_sessions s
		JOIN users u ON u.id = s.user_id
		WHERE s.refresh_token_hash = $1 AND u.is_active = TRUE
	`, hash).Scan(&sessionID, &userID, &expiresAt, &revokedAt)
	if err != nil {
		return "", "", fmt.Errorf("invalid refresh token")
	}
	if revokedAt != nil || time.Now().UTC().After(expiresAt) {
		return "", "", fmt.Errorf("refresh token expired or revoked")
	}

	if _, err := tx.Exec(ctx, `UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1`, sessionID); err != nil {
		return "", "", err
	}

	nextRaw, err := GenerateOpaqueToken()
	if err != nil {
		return "", "", err
	}
	nextHash := HashToken(nextRaw)
	if _, err := tx.Exec(ctx, `
		INSERT INTO user_sessions (user_id, refresh_token_hash, device_info, expires_at)
		VALUES ($1, $2, $3, $4)
	`, userID, nextHash, deviceInfo, time.Now().UTC().Add(ttl)); err != nil {
		return "", "", err
	}

	if err := tx.Commit(ctx); err != nil {
		return "", "", err
	}
	return userID, nextRaw, nil
}

// RevokeAllUserSessions revokes all active refresh tokens for a user (used on logout or account deactivation).
func (r *AuthRepository) RevokeAllUserSessions(ctx context.Context, userID string) error {
	_, err := r.Pool.Exec(ctx, `
		UPDATE user_sessions SET revoked_at = NOW()
		WHERE user_id = $1 AND revoked_at IS NULL
	`, userID)
	return err
}

// DeactivateAccount soft-deletes a user account and revokes all active sessions.
func (r *AuthRepository) DeactivateAccount(ctx context.Context, userID string) error {
	tx, err := r.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE id = $1`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, userID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
