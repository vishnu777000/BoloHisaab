package handlers

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
	"github.com/bolohisaab/backend/internal/models"
)

type PaymentHandler struct {
	Pool *pgxpool.Pool
}

func (h *PaymentHandler) ListPayments(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT p.id, p.user_id, p.employer_id, e.name, p.client_sync_id, p.amount,
		       to_char(p.payment_date, 'YYYY-MM-DD'), p.payment_method, p.payment_type,
		       p.notes, p.verification_status, p.created_at
		FROM payments p
		LEFT JOIN employers e ON e.id = p.employer_id
		WHERE p.user_id = $1
		ORDER BY p.payment_date DESC, p.created_at DESC
		LIMIT 100
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load payments")
		return
	}
	defer rows.Close()

	list := []models.Payment{}
	for rows.Next() {
		var p models.Payment
		if err := rows.Scan(&p.ID, &p.UserID, &p.EmployerID, &p.EmployerName, &p.ClientSyncID,
			&p.Amount, &p.PaymentDate, &p.PaymentMethod, &p.PaymentType,
			&p.Notes, &p.VerificationStatus, &p.CreatedAt); err == nil {
			list = append(list, p)
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"payments": list})
}

func (h *PaymentHandler) GetPayment(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	var p models.Payment
	err := h.Pool.QueryRow(r.Context(), `
		SELECT p.id, p.user_id, p.employer_id, e.name, p.client_sync_id, p.amount,
		       to_char(p.payment_date, 'YYYY-MM-DD'), p.payment_method, p.payment_type,
		       p.notes, p.verification_status, p.created_at
		FROM payments p
		LEFT JOIN employers e ON e.id = p.employer_id
		WHERE p.id = $1 AND p.user_id = $2
	`, id, userID).Scan(&p.ID, &p.UserID, &p.EmployerID, &p.EmployerName, &p.ClientSyncID,
		&p.Amount, &p.PaymentDate, &p.PaymentMethod, &p.PaymentType,
		&p.Notes, &p.VerificationStatus, &p.CreatedAt)
	if err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Payment not found")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, p)
}

func (h *PaymentHandler) CreatePayment(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		EmployerID   *string `json:"employer_id"`
		WorkEntryID  *string `json:"work_entry_id"`
		ClientSyncID *string `json:"client_sync_id"`
		Amount       int64   `json:"amount"`
		PaymentDate  string  `json:"payment_date"`
		Method       string  `json:"payment_method"`
		Type         string  `json:"payment_type"`
		Notes        string  `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Amount <= 0 || req.PaymentDate == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Positive amount and payment_date are required")
		return
	}
	if req.Method == "" {
		req.Method = "cash"
	}
	if req.Type == "" {
		req.Type = "wage"
	}

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	if req.ClientSyncID != nil && *req.ClientSyncID != "" {
		var existingID string
		if err := tx.QueryRow(r.Context(), `SELECT id FROM payments WHERE user_id = $1 AND client_sync_id = $2`, userID, *req.ClientSyncID).Scan(&existingID); err == nil {
			middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"id": existingID, "duplicate_skipped": true})
			return
		}
	}

	var payID string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO payments (user_id, employer_id, client_sync_id, amount, payment_date, payment_method, payment_type, notes)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id
	`, userID, req.EmployerID, req.ClientSyncID, req.Amount, req.PaymentDate, req.Method, req.Type, req.Notes).Scan(&payID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to create payment")
		return
	}

	// Auto-allocate to specific entry or oldest pending entries (FIFO)
	if req.WorkEntryID != nil && *req.WorkEntryID != "" {
		_, _ = tx.Exec(r.Context(), `INSERT INTO payment_allocations (payment_id, work_entry_id, allocated_amount) VALUES ($1, $2, $3)`, payID, *req.WorkEntryID, req.Amount)
	} else {
		remaining := req.Amount
		rows, err := tx.Query(r.Context(), `
			SELECT w.id, w.agreed_wage - COALESCE(SUM(pa.allocated_amount), 0) AS owed
			FROM work_entries w
			LEFT JOIN payment_allocations pa ON pa.work_entry_id = w.id
			WHERE w.user_id = $1 AND w.is_deleted = FALSE
			GROUP BY w.id
			HAVING w.agreed_wage - COALESCE(SUM(pa.allocated_amount), 0) > 0
			ORDER BY w.work_date ASC
		`, userID)
		if err == nil {
			type pendingRow struct {
				id   string
				owed int64
			}
			var targets []pendingRow
			for rows.Next() {
				var pr pendingRow
				if rows.Scan(&pr.id, &pr.owed) == nil {
					targets = append(targets, pr)
				}
			}
			rows.Close()
			for _, t := range targets {
				if remaining <= 0 {
					break
				}
				alloc := remaining
				if t.owed < alloc {
					alloc = t.owed
				}
				_, _ = tx.Exec(r.Context(), `INSERT INTO payment_allocations (payment_id, work_entry_id, allocated_amount) VALUES ($1, $2, $3)`, payID, t.id, alloc)
				remaining -= alloc
			}
		}
	}

	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Commit failed")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": payID, "amount": req.Amount}, "Payment recorded")
}

func (h *PaymentHandler) ListAdvances(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT a.id, a.user_id, a.employer_id, e.name, a.amount,
		       to_char(a.advance_date, 'YYYY-MM-DD'), a.purpose, a.repaid_amount,
		       a.repayment_status, a.created_at
		FROM advances a
		LEFT JOIN employers e ON e.id = a.employer_id
		WHERE a.user_id = $1
		ORDER BY a.advance_date DESC
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load advances")
		return
	}
	defer rows.Close()
	list := []models.Advance{}
	for rows.Next() {
		var a models.Advance
		if rows.Scan(&a.ID, &a.UserID, &a.EmployerID, &a.EmployerName, &a.Amount,
			&a.AdvanceDate, &a.Purpose, &a.RepaidAmount, &a.RepaymentStatus, &a.CreatedAt) == nil {
			list = append(list, a)
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"advances": list})
}

func (h *PaymentHandler) CreateAdvance(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		EmployerID  *string `json:"employer_id"`
		Amount      int64   `json:"amount"`
		AdvanceDate string  `json:"advance_date"`
		Purpose     string  `json:"purpose"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Amount <= 0 || req.AdvanceDate == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Positive amount and advance_date are required")
		return
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO advances (user_id, employer_id, amount, advance_date, purpose)
		VALUES ($1, $2, $3, $4, $5) RETURNING id
	`, userID, req.EmployerID, req.Amount, req.AdvanceDate, req.Purpose).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to save advance")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": id}, "Advance recorded")
}

func (h *PaymentHandler) UpdateAdvance(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	var req struct {
		RepaidAmount    int64  `json:"repaid_amount"`
		RepaymentStatus string `json:"repayment_status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid request")
		return
	}
	if req.RepaymentStatus == "" {
		req.RepaymentStatus = "repaid"
	}
	tag, err := h.Pool.Exec(r.Context(), `
		UPDATE advances SET repaid_amount = $3, repayment_status = $4 WHERE id = $1 AND user_id = $2
	`, id, userID, req.RepaidAmount, req.RepaymentStatus)
	if err != nil || tag.RowsAffected() == 0 {
		middleware.WriteError(w, http.StatusNotFound, "Advance not found")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": id}, "Advance updated")
}

func (h *PaymentHandler) ListEmployers(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `SELECT id, user_id, name, contact, location, created_at FROM employers WHERE user_id = $1 ORDER BY name`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load employers")
		return
	}
	defer rows.Close()
	list := []models.Employer{}
	for rows.Next() {
		var e models.Employer
		if rows.Scan(&e.ID, &e.UserID, &e.Name, &e.Contact, &e.Location, &e.CreatedAt) == nil {
			list = append(list, e)
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"employers": list})
}

func (h *PaymentHandler) CreateEmployer(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Name     string `json:"name"`
		Contact  string `json:"contact"`
		Location string `json:"location"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Name == "" {
		middleware.WriteError(w, http.StatusBadRequest, "Employer name is required")
		return
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `INSERT INTO employers (user_id, name, contact, location) VALUES ($1, $2, $3, $4) RETURNING id`, userID, req.Name, req.Contact, req.Location).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not create employer")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": id, "name": req.Name})
}
