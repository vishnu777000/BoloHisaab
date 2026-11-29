package handlers

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
)

type MarketplaceExpenseHandler struct {
	Pool *pgxpool.Pool
}

func (h *MarketplaceExpenseHandler) ListExpenses(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, category, amount, to_char(expense_date, 'YYYY-MM-DD'), notes
		FROM personal_expenses
		WHERE user_id = $1
		ORDER BY expense_date DESC, created_at DESC
		LIMIT 100
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load expenses")
		return
	}
	defer rows.Close()

	list := []map[string]interface{}{}
	var total int64
	for rows.Next() {
		var id, cat, dt, notes string
		var amt int64
		if rows.Scan(&id, &cat, &amt, &dt, &notes) == nil {
			total += amt
			list = append(list, map[string]interface{}{
				"id":           id,
				"category":     cat,
				"amount":       amt,
				"expense_date": dt,
				"notes":        notes,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"expenses":      list,
		"total_expense": total,
	})
}

func (h *MarketplaceExpenseHandler) CreateExpense(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Category    string `json:"category"`
		Amount      int64  `json:"amount"`
		ExpenseDate string `json:"expense_date"`
		Notes       string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Amount <= 0 {
		middleware.WriteError(w, http.StatusBadRequest, "Positive expense amount is required")
		return
	}
	switch req.Category {
	case "food", "travel", "tools", "family", "medical", "other":
	default:
		req.Category = "other"
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO personal_expenses (user_id, category, amount, expense_date, notes)
		VALUES ($1, $2, $3, COALESCE(NULLIF($4, '')::date, CURRENT_DATE), $5)
		RETURNING id
	`, userID, req.Category, req.Amount, req.ExpenseDate, req.Notes).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not save expense")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": id}, "Expense recorded")
}

func (h *MarketplaceExpenseHandler) DeleteExpense(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	id := chi.URLParam(r, "id")
	tag, err := h.Pool.Exec(r.Context(), `DELETE FROM personal_expenses WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil || tag.RowsAffected() == 0 {
		middleware.WriteError(w, http.StatusNotFound, "Expense not found")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]string{"id": id})
}

func (h *MarketplaceExpenseHandler) ListJobs(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	skill := strings.TrimSpace(r.URL.Query().Get("skill"))
	location := strings.TrimSpace(r.URL.Query().Get("location"))

	rows, err := h.Pool.Query(r.Context(), `
		SELECT j.id, j.title, j.skill_required, j.location, j.daily_wage, j.workers_needed,
		       j.duration_text, j.description, u.name AS contractor_name,
		       EXISTS (SELECT 1 FROM job_applications ja WHERE ja.job_id = j.id AND ja.worker_id = $1) AS has_applied
		FROM job_listings j
		JOIN users u ON u.id = j.contractor_id
		WHERE j.status = 'open'
		  AND ($2 = '' OR LOWER(j.skill_required) LIKE '%' || LOWER($2) || '%' OR LOWER(j.title) LIKE '%' || LOWER($2) || '%')
		  AND ($3 = '' OR LOWER(j.location) LIKE '%' || LOWER($3) || '%')
		ORDER BY j.created_at DESC
		LIMIT 100
	`, userID, skill, location)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load jobs")
		return
	}
	defer rows.Close()

	jobs := []map[string]interface{}{}
	for rows.Next() {
		var id, title, sk, loc, dur, desc, cName string
		var wage, needed int64
		var applied bool
		if rows.Scan(&id, &title, &sk, &loc, &wage, &needed, &dur, &desc, &cName, &applied) == nil {
			jobs = append(jobs, map[string]interface{}{
				"id":              id,
				"title":           title,
				"skill_required":  sk,
				"location":        loc,
				"daily_wage":      wage,
				"workers_needed":  needed,
				"duration_text":   dur,
				"description":     desc,
				"contractor_name": cName,
				"has_applied":     applied,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"jobs": jobs})
}

func (h *MarketplaceExpenseHandler) CreateJob(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		Title         string `json:"title"`
		SkillRequired string `json:"skill_required"`
		Location      string `json:"location"`
		DailyWage     int64  `json:"daily_wage"`
		WorkersNeeded int    `json:"workers_needed"`
		DurationText  string `json:"duration_text"`
		Description   string `json:"description"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Title) == "" || req.DailyWage <= 0 {
		middleware.WriteError(w, http.StatusBadRequest, "Job title and positive daily_wage are required")
		return
	}
	if req.WorkersNeeded <= 0 {
		req.WorkersNeeded = 1
	}
	if req.SkillRequired == "" {
		req.SkillRequired = "General"
	}
	if req.DurationText == "" {
		req.DurationText = "1 month"
	}

	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO job_listings (contractor_id, title, skill_required, location, daily_wage, workers_needed, duration_text, description)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id
	`, userID, strings.TrimSpace(req.Title), req.SkillRequired, req.Location, req.DailyWage, req.WorkersNeeded, req.DurationText, req.Description).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to post job")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": id}, "Job posted")
}

func (h *MarketplaceExpenseHandler) ApplyJob(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	jobID := chi.URLParam(r, "id")
	var req struct {
		Note string `json:"note"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)

	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO job_applications (job_id, worker_id, note)
		VALUES ($1, $2, $3)
		ON CONFLICT (job_id, worker_id) DO UPDATE SET note = EXCLUDED.note
		RETURNING id
	`, jobID, userID, req.Note).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Could not apply to job")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]string{"id": id, "status": "applied"}, "Application submitted")
}

func (h *MarketplaceExpenseHandler) MyApplications(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT ja.id, j.id, j.title, j.location, j.daily_wage, ja.status, u.name
		FROM job_applications ja
		JOIN job_listings j ON j.id = ja.job_id
		JOIN users u ON u.id = j.contractor_id
		WHERE ja.worker_id = $1
		ORDER BY ja.created_at DESC
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load applications")
		return
	}
	defer rows.Close()

	apps := []map[string]interface{}{}
	for rows.Next() {
		var appID, jobID, title, loc, status, cName string
		var wage int64
		if rows.Scan(&appID, &jobID, &title, &loc, &wage, &status, &cName) == nil {
			apps = append(apps, map[string]interface{}{
				"id":              appID,
				"job_id":          jobID,
				"title":           title,
				"location":        loc,
				"daily_wage":      wage,
				"status":          status,
				"contractor_name": cName,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"applications": apps})
}
