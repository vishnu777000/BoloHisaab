package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
)

type VerificationV2Handler struct {
	Pool *pgxpool.Pool
}

func ValidateVerificationDecision(decision string) bool {
	return decision == "confirmed" || decision == "disputed"
}

func (h *VerificationV2Handler) ListPending(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT DISTINCT we.id, we.user_id, u.name, to_char(we.work_date, 'YYYY-MM-DD'),
		       we.working_hours::float8, we.agreed_wage, we.verification_status, COALESCE(we.notes, '')
		FROM work_entries we
		JOIN users u ON u.id = we.user_id
		LEFT JOIN organization_members om ON om.user_id = we.user_id
		LEFT JOIN organizations o ON o.id = om.organization_id
		WHERE we.is_deleted = FALSE
		  AND (we.user_id = $1 OR o.owner_id = $1)
		  AND we.verification_status IN ('worker_reported', 'disputed')
		ORDER BY we.work_date DESC
		LIMIT 100
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load verification queue")
		return
	}
	defer rows.Close()

	items := []map[string]interface{}{}
	for rows.Next() {
		var id, wid, wname, wdate, vstatus, notes string
		var hours float64
		var wage int64
		if rows.Scan(&id, &wid, &wname, &wdate, &hours, &wage, &vstatus, &notes) == nil {
			items = append(items, map[string]interface{}{
				"id":                  id,
				"worker_id":           wid,
				"worker_name":         wname,
				"work_date":           wdate,
				"working_hours":       hours,
				"agreed_wage":         wage,
				"verification_status": vstatus,
				"notes":               notes,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"items": items})
}

func (h *VerificationV2Handler) ConfirmEntry(w http.ResponseWriter, r *http.Request) {
	h.decideEntry(w, r, "confirmed")
}

func (h *VerificationV2Handler) DisputeEntry(w http.ResponseWriter, r *http.Request) {
	h.decideEntry(w, r, "disputed")
}

func (h *VerificationV2Handler) decideEntry(w http.ResponseWriter, r *http.Request, decision string) {
	if !ValidateVerificationDecision(decision) {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid verification decision")
		return
	}
	entryID := chi.URLParam(r, "id")
	verifierID := middleware.GetUserID(r)

	var req struct {
		OrganizationID *string `json:"organization_id"`
		Reason         string  `json:"reason"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	var workerID string
	var agreedWage int64
	if err := tx.QueryRow(r.Context(), `
		SELECT user_id, agreed_wage FROM work_entries WHERE id = $1 AND is_deleted = FALSE
	`, entryID).Scan(&workerID, &agreedWage); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Work entry not found")
		return
	}

	nextStatus := "employer_confirmed"
	if decision == "disputed" {
		nextStatus = "disputed"
	}

	if _, err := tx.Exec(r.Context(), `
		UPDATE work_entries SET verification_status = $2, updated_at = NOW() WHERE id = $1
	`, entryID, nextStatus); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update verification status")
		return
	}

	if _, err := tx.Exec(r.Context(), `
		INSERT INTO work_entry_verifications (work_entry_id, organization_id, verifier_id, decision, reason)
		VALUES ($1, $2, $3, $4, $5)
	`, entryID, req.OrganizationID, verifierID, decision, strings.TrimSpace(req.Reason)); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to log verification")
		return
	}

	if decision == "confirmed" {
		idempKey := fmt.Sprintf("wage_accrual:%s", entryID)
		if _, err := tx.Exec(r.Context(), `
			INSERT INTO financial_events (user_id, organization_id, event_type, amount, reference_id, idempotency_key, notes)
			VALUES ($1, $2, 'wage_accrual', $3, $4, $5, 'Employer confirmed work entry')
			ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL AND idempotency_key != '' DO NOTHING
		`, workerID, req.OrganizationID, agreedWage, entryID, idempKey); err != nil {
			middleware.WriteError(w, http.StatusInternalServerError, "Failed to record wage accrual")
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not commit verification")
		return
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"work_entry_id":       entryID,
		"verification_status": nextStatus,
	}, "Verification recorded")
}

// CorrectEntry records an auditable correction with previous_value, new_value, reason, and actor_id.
func (h *VerificationV2Handler) CorrectEntry(w http.ResponseWriter, r *http.Request) {
	entryID := chi.URLParam(r, "id")
	actorID := middleware.GetUserID(r)
	var req struct {
		NewWage int64  `json:"new_wage"`
		Reason  string `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.NewWage < 0 || strings.TrimSpace(req.Reason) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "non-negative new_wage and reason are required")
		return
	}

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	var prevWage int64
	if err := tx.QueryRow(r.Context(), `SELECT agreed_wage FROM work_entries WHERE id = $1 AND is_deleted = FALSE`, entryID).Scan(&prevWage); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Work entry not found")
		return
	}

	if _, err := tx.Exec(r.Context(), `
		INSERT INTO work_corrections (work_entry_id, actor_id, field_name, previous_value, new_value, reason, verification_status)
		VALUES ($1, $2, 'agreed_wage', $3, $4, $5, 'applied')
	`, entryID, actorID, fmt.Sprintf("%d", prevWage), fmt.Sprintf("%d", req.NewWage), strings.TrimSpace(req.Reason)); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to record correction audit")
		return
	}

	if _, err := tx.Exec(r.Context(), `UPDATE work_entries SET agreed_wage = $2, updated_at = NOW() WHERE id = $1`, entryID, req.NewWage); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update work entry")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not commit correction")
		return
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"work_entry_id": entryID,
		"previous_wage": prevWage,
		"new_wage":      req.NewWage,
	}, "Auditable correction saved")
}

func (h *VerificationV2Handler) EntryHistory(w http.ResponseWriter, r *http.Request) {
	entryID := chi.URLParam(r, "id")
	corrRows, err := h.Pool.Query(r.Context(), `
		SELECT wc.id, u.name, wc.field_name, wc.previous_value, wc.new_value, wc.reason, wc.created_at
		FROM work_corrections wc
		JOIN users u ON u.id = wc.actor_id
		WHERE wc.work_entry_id = $1
		ORDER BY wc.created_at DESC
	`, entryID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load history")
		return
	}
	defer corrRows.Close()

	corrections := []map[string]interface{}{}
	for corrRows.Next() {
		var id, actor, field, prevVal, newVal, reason string
		var ts interface{}
		if corrRows.Scan(&id, &actor, &field, &prevVal, &newVal, &reason, &ts) == nil {
			corrections = append(corrections, map[string]interface{}{
				"id":             id,
				"actor":          actor,
				"field_name":     field,
				"previous_value": prevVal,
				"new_value":      newVal,
				"reason":         reason,
				"created_at":     ts,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"corrections": corrections})
}
