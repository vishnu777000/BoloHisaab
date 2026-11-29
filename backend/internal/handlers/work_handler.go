package handlers

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/models"
	"github.com/bolohisaab/backend/internal/services"
)

type WorkHandler struct {
	Pool *pgxpool.Pool
}

func (h *WorkHandler) List(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT w.id, w.user_id, w.employer_id, e.name, w.client_sync_id,
		       to_char(w.work_date, 'YYYY-MM-DD'), w.start_time, w.end_time,
		       w.break_duration_mins, w.working_hours::float8, w.wage_type,
		       w.agreed_wage,
		       COALESCE(SUM(pa.allocated_amount), 0) AS paid_amount,
		       w.status, w.verification_status, w.notes, w.created_at, w.updated_at
		FROM work_entries w
		LEFT JOIN employers e ON e.id = w.employer_id
		LEFT JOIN payment_allocations pa ON pa.work_entry_id = w.id
		WHERE w.user_id = $1 AND w.is_deleted = FALSE
		GROUP BY w.id, e.name
		ORDER BY w.work_date DESC, w.created_at DESC
		LIMIT 200
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load work entries")
		return
	}
	defer rows.Close()

	entries := []models.WorkEntry{}
	for rows.Next() {
		var we models.WorkEntry
		if err := rows.Scan(
			&we.ID, &we.UserID, &we.EmployerID, &we.EmployerName, &we.ClientSyncID,
			&we.WorkDate, &we.StartTime, &we.EndTime, &we.BreakDurationMins,
			&we.WorkingHours, &we.WageType, &we.AgreedWage, &we.PaidAmount,
			&we.Status, &we.VerificationStatus, &we.Notes, &we.CreatedAt, &we.UpdatedAt,
		); err == nil {
			we.PendingAmount = services.CalculateOutstanding(we.AgreedWage, we.PaidAmount)
			we.Status = services.DetermineEntryStatus(we.AgreedWage, we.PaidAmount)
			entries = append(entries, we)
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"entries": entries})
}

func (h *WorkHandler) GetOne(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	var we models.WorkEntry
	err := h.Pool.QueryRow(r.Context(), `
		SELECT w.id, w.user_id, w.employer_id, e.name, w.client_sync_id,
		       to_char(w.work_date, 'YYYY-MM-DD'), w.start_time, w.end_time,
		       w.break_duration_mins, w.working_hours::float8, w.wage_type,
		       w.agreed_wage,
		       COALESCE(SUM(pa.allocated_amount), 0) AS paid_amount,
		       w.status, w.verification_status, w.notes, w.created_at, w.updated_at
		FROM work_entries w
		LEFT JOIN employers e ON e.id = w.employer_id
		LEFT JOIN payment_allocations pa ON pa.work_entry_id = w.id
		WHERE w.id = $1 AND w.user_id = $2 AND w.is_deleted = FALSE
		GROUP BY w.id, e.name
	`, id, userID).Scan(
		&we.ID, &we.UserID, &we.EmployerID, &we.EmployerName, &we.ClientSyncID,
		&we.WorkDate, &we.StartTime, &we.EndTime, &we.BreakDurationMins,
		&we.WorkingHours, &we.WageType, &we.AgreedWage, &we.PaidAmount,
		&we.Status, &we.VerificationStatus, &we.Notes, &we.CreatedAt, &we.UpdatedAt,
	)
	if err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Work entry not found")
		return
	}
	we.PendingAmount = services.CalculateOutstanding(we.AgreedWage, we.PaidAmount)
	we.Status = services.DetermineEntryStatus(we.AgreedWage, we.PaidAmount)
	middleware.WriteSuccess(w, http.StatusOK, we)
}

func (h *WorkHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		EmployerID     *string  `json:"employer_id"`
		ClientSyncID   *string  `json:"client_sync_id"`
		WorkDate       string   `json:"work_date"`
		StartTime      string   `json:"start_time"`
		EndTime        string   `json:"end_time"`
		BreakDuration  int      `json:"break_duration"`
		WorkingHours   *float64 `json:"working_hours"`
		WageType       string   `json:"wage_type"`
		AgreedWage     int64    `json:"agreed_wage"`
		AmountReceived int64    `json:"amount_received"`
		Notes          string   `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.WorkDate == "" || req.AgreedWage < 0 || req.AmountReceived < 0 {
		middleware.WriteError(w, http.StatusBadRequest, "Valid work_date and non-negative amounts are required")
		return
	}
	if req.StartTime == "" {
		req.StartTime = "08:00"
	}
	if req.EndTime == "" {
		req.EndTime = "17:00"
	}
	if req.WageType == "" {
		req.WageType = "daily"
	}

	hours, err := services.CalculateWorkingHours(req.StartTime, req.EndTime, req.BreakDuration)
	if err != nil && req.WorkingHours != nil && *req.WorkingHours > 0 {
		hours = *req.WorkingHours
	} else if err != nil {
		hours = 8.0
	}

	status := services.DetermineEntryStatus(req.AgreedWage, req.AmountReceived)

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	// Duplicate prevention via client_sync_id
	if req.ClientSyncID != nil && *req.ClientSyncID != "" {
		var existingID string
		if err := tx.QueryRow(r.Context(), `SELECT id FROM work_entries WHERE user_id = $1 AND client_sync_id = $2`, userID, *req.ClientSyncID).Scan(&existingID); err == nil {
			middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"id": existingID, "duplicate_skipped": true})
			return
		}
	}

	var entryID string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO work_entries (user_id, employer_id, client_sync_id, work_date, start_time, end_time, break_duration_mins, working_hours, wage_type, agreed_wage, status, notes)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		RETURNING id
	`, userID, req.EmployerID, req.ClientSyncID, req.WorkDate, req.StartTime, req.EndTime, req.BreakDuration, hours, req.WageType, req.AgreedWage, status, req.Notes).Scan(&entryID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not save work entry")
		return
	}

	if req.AmountReceived > 0 {
		var payID string
		err = tx.QueryRow(r.Context(), `
			INSERT INTO payments (user_id, employer_id, amount, payment_date, payment_method, payment_type, notes)
			VALUES ($1, $2, $3, $4, 'cash', 'wage', 'Recorded with work entry')
			RETURNING id
		`, userID, req.EmployerID, req.AmountReceived, req.WorkDate).Scan(&payID)
		if err != nil {
			middleware.WriteError(w, http.StatusInternalServerError, "Could not record initial payment")
			return
		}
		if _, err := tx.Exec(r.Context(), `
			INSERT INTO payment_allocations (payment_id, work_entry_id, allocated_amount)
			VALUES ($1, $2, $3)
		`, payID, entryID, req.AmountReceived); err != nil {
			middleware.WriteError(w, http.StatusInternalServerError, "Could not allocate payment")
			return
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Commit failed")
		return
	}

	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":             entryID,
		"working_hours":  hours,
		"agreed_wage":    req.AgreedWage,
		"paid_amount":    req.AmountReceived,
		"pending_amount": services.CalculateOutstanding(req.AgreedWage, req.AmountReceived),
		"status":         status,
	}, "Work entry created")
}

func (h *WorkHandler) Update(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	var req struct {
		WorkDate      string `json:"work_date"`
		StartTime     string `json:"start_time"`
		EndTime       string `json:"end_time"`
		BreakDuration int    `json:"break_duration"`
		AgreedWage    int64  `json:"agreed_wage"`
		Notes         string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	hours, err := services.CalculateWorkingHours(req.StartTime, req.EndTime, req.BreakDuration)
	if err != nil {
		hours = 8.0
	}

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	var prevWage int64
	if err := tx.QueryRow(r.Context(), `SELECT agreed_wage FROM work_entries WHERE id = $1 AND user_id = $2 AND is_deleted = FALSE`, id, userID).Scan(&prevWage); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Work entry not found")
		return
	}

	if _, err := tx.Exec(r.Context(), `
		UPDATE work_entries SET work_date = $3, start_time = $4, end_time = $5, break_duration_mins = $6, working_hours = $7, agreed_wage = $8, notes = $9, updated_at = NOW()
		WHERE id = $1 AND user_id = $2
	`, id, userID, req.WorkDate, req.StartTime, req.EndTime, req.BreakDuration, hours, req.AgreedWage, req.Notes); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not update entry")
		return
	}

	prevJSON, _ := json.Marshal(map[string]interface{}{"agreed_wage": prevWage})
	newJSON, _ := json.Marshal(map[string]interface{}{"agreed_wage": req.AgreedWage, "work_date": req.WorkDate})
	_, _ = tx.Exec(r.Context(), `
		INSERT INTO audit_logs (user_id, entity_type, entity_id, action, previous_value, new_value)
		VALUES ($1, 'work_entry', $2, 'update', $3, $4)
	`, userID, id, prevJSON, newJSON)

	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Commit failed")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"id": id}, "Work entry updated")
}

func (h *WorkHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	tag, err := h.Pool.Exec(r.Context(), `UPDATE work_entries SET is_deleted = TRUE, updated_at = NOW() WHERE id = $1 AND user_id = $2 AND is_deleted = FALSE`, id, userID)
	if err != nil || tag.RowsAffected() == 0 {
		middleware.WriteError(w, http.StatusNotFound, "Work entry not found")
		return
	}
	_, _ = h.Pool.Exec(r.Context(), `
		INSERT INTO audit_logs (user_id, entity_type, entity_id, action) VALUES ($1, 'work_entry', $2, 'delete')
	`, userID, id)
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": id}, "Work entry deleted")
}
