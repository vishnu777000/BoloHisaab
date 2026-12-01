package handlers

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bolohisaab/backend/internal/middleware"
)

type DisputeV2Handler struct {
	Pool *pgxpool.Pool
}

var validDisputeStatuses = map[string]bool{
	"open":                       true,
	"under_review":               true,
	"awaiting_employer_response": true,
	"awaiting_worker_response":   true,
	"resolved":                   true,
	"closed":                     true,
}

func IsValidDisputeStatus(status string) bool {
	return validDisputeStatuses[status]
}

func (h *DisputeV2Handler) ListDisputes(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT d.id, d.dispute_type, d.expected_amount, d.recorded_amount, d.description, d.status, d.created_at
		FROM disputes d
		LEFT JOIN organizations o ON o.id = d.organization_id
		WHERE d.worker_id = $1 OR o.owner_id = $1
		ORDER BY d.created_at DESC
		LIMIT 50
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load disputes")
		return
	}
	defer rows.Close()

	list := []map[string]interface{}{}
	for rows.Next() {
		var id, dtype, desc, status string
		var exp, rec int64
		var ts interface{}
		if rows.Scan(&id, &dtype, &exp, &rec, &desc, &status, &ts) == nil {
			list = append(list, map[string]interface{}{
				"id":              id,
				"dispute_type":    dtype,
				"expected_amount": exp,
				"recorded_amount": rec,
				"description":     desc,
				"status":          status,
				"created_at":      ts,
			})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"disputes": list,
		"notice":   "BoloHisaab provides recordkeeping and coordination only; it does not offer legal arbitration.",
	})
}

func (h *DisputeV2Handler) CreateDispute(w http.ResponseWriter, r *http.Request) {
	workerID := middleware.GetUserID(r)
	var req struct {
		OrganizationID *string `json:"organization_id"`
		WorkEntryID    *string `json:"work_entry_id"`
		DisputeType    string  `json:"dispute_type"`
		ExpectedAmount int64   `json:"expected_amount"`
		RecordedAmount int64   `json:"recorded_amount"`
		Description    string  `json:"description"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Description) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "description is required")
		return
	}
	if req.DisputeType != "incorrect_wage" && req.DisputeType != "missing_payment" && req.DisputeType != "hours_mismatch" && req.DisputeType != "other" {
		req.DisputeType = "incorrect_wage"
	}

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	var id string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO disputes (worker_id, organization_id, work_entry_id, dispute_type, expected_amount, recorded_amount, description, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7, 'open')
		RETURNING id
	`, workerID, req.OrganizationID, req.WorkEntryID, req.DisputeType, req.ExpectedAmount, req.RecordedAmount, strings.TrimSpace(req.Description)).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to create dispute")
		return
	}

	if _, err := tx.Exec(r.Context(), `
		INSERT INTO dispute_history (dispute_id, actor_id, from_status, to_status, note)
		VALUES ($1, $2, '', 'open', 'Dispute opened for recordkeeping review')
	`, id, workerID); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to record dispute history")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not commit dispute")
		return
	}

	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{
		"id":           id,
		"status":       "open",
		"dispute_type": req.DisputeType,
	}, "Dispute logged")
}

func (h *DisputeV2Handler) AddEvidence(w http.ResponseWriter, r *http.Request) {
	disputeID := chi.URLParam(r, "id")
	userID := middleware.GetUserID(r)
	var req struct {
		EvidenceType string `json:"evidence_type"`
		Notes        string `json:"notes"`
		DocumentRef  string `json:"document_ref"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Notes) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "evidence notes are required")
		return
	}
	if req.EvidenceType == "" {
		req.EvidenceType = "note"
	}
	var id string
	err := h.Pool.QueryRow(r.Context(), `
		INSERT INTO dispute_evidence (dispute_id, submitted_by, evidence_type, notes, document_ref)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id
	`, disputeID, userID, req.EvidenceType, strings.TrimSpace(req.Notes), strings.TrimSpace(req.DocumentRef)).Scan(&id)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to attach evidence")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, map[string]interface{}{"id": id}, "Evidence added")
}

func (h *DisputeV2Handler) UpdateStatus(w http.ResponseWriter, r *http.Request) {
	disputeID := chi.URLParam(r, "id")
	actorID := middleware.GetUserID(r)
	var req struct {
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !IsValidDisputeStatus(req.Status) {
		middleware.WriteError(w, http.StatusBadRequest, "valid dispute status is required")
		return
	}

	tx, err := h.Pool.Begin(r.Context())
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Database error")
		return
	}
	defer tx.Rollback(r.Context())

	var prevStatus string
	if err := tx.QueryRow(r.Context(), `SELECT status FROM disputes WHERE id = $1`, disputeID).Scan(&prevStatus); err != nil {
		middleware.WriteError(w, http.StatusNotFound, "Dispute not found")
		return
	}
	if _, err := tx.Exec(r.Context(), `UPDATE disputes SET status = $2, updated_at = NOW() WHERE id = $1`, disputeID, req.Status); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to update dispute")
		return
	}
	if _, err := tx.Exec(r.Context(), `
		INSERT INTO dispute_history (dispute_id, actor_id, from_status, to_status, note)
		VALUES ($1, $2, $3, $4, $5)
	`, disputeID, actorID, prevStatus, req.Status, strings.TrimSpace(req.Note)); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to log dispute history")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Could not commit status update")
		return
	}

	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{
		"id":          disputeID,
		"from_status": prevStatus,
		"status":      req.Status,
	}, "Dispute status updated")
}

func (h *DisputeV2Handler) GetConsent(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var mkt, hist, fam bool
	err := h.Pool.QueryRow(r.Context(), `
		SELECT share_profile_in_marketplace, share_employment_history, share_family_summary
		FROM worker_consent_settings WHERE user_id = $1
	`, userID).Scan(&mkt, &hist, &fam)
	if err != nil {
		mkt, hist, fam = false, false, false
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]bool{
		"share_profile_in_marketplace": mkt,
		"share_employment_history":     hist,
		"share_family_summary":         fam,
	})
}

func (h *DisputeV2Handler) UpdateConsent(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		ShareProfileInMarketplace bool `json:"share_profile_in_marketplace"`
		ShareEmploymentHistory    bool `json:"share_employment_history"`
		ShareFamilySummary        bool `json:"share_family_summary"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		middleware.WriteError(w, http.StatusBadRequest, "Invalid consent payload")
		return
	}
	_, err := h.Pool.Exec(r.Context(), `
		INSERT INTO worker_consent_settings (user_id, share_profile_in_marketplace, share_employment_history, share_family_summary, updated_at)
		VALUES ($1, $2, $3, $4, NOW())
		ON CONFLICT (user_id) DO UPDATE SET
			share_profile_in_marketplace = EXCLUDED.share_profile_in_marketplace,
			share_employment_history = EXCLUDED.share_employment_history,
			share_family_summary = EXCLUDED.share_family_summary,
			updated_at = NOW()
	`, userID, req.ShareProfileInMarketplace, req.ShareEmploymentHistory, req.ShareFamilySummary)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to save consent settings")
		return
	}
	middleware.WriteSuccess(w, http.StatusOK, req, "Sharing consent updated")
}

func (h *DisputeV2Handler) ListSkills(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	rows, err := h.Pool.Query(r.Context(), `
		SELECT id, skill_name, experience_years FROM worker_skills WHERE user_id = $1 ORDER BY created_at DESC
	`, userID)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to load skills")
		return
	}
	defer rows.Close()
	skills := []map[string]interface{}{}
	for rows.Next() {
		var id, name string
		var yrs int
		if rows.Scan(&id, &name, &yrs) == nil {
			skills = append(skills, map[string]interface{}{"id": id, "skill_name": name, "experience_years": yrs})
		}
	}
	middleware.WriteSuccess(w, http.StatusOK, map[string]interface{}{"skills": skills})
}

func (h *DisputeV2Handler) AddSkill(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req struct {
		SkillName       string `json:"skill_name"`
		ExperienceYears int    `json:"experience_years"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.SkillName) == "" {
		middleware.WriteError(w, http.StatusBadRequest, "skill_name is required")
		return
	}
	if req.ExperienceYears < 0 {
		req.ExperienceYears = 0
	}
	_, err := h.Pool.Exec(r.Context(), `
		INSERT INTO worker_skills (user_id, skill_name, experience_years)
		VALUES ($1, $2, $3)
		ON CONFLICT (user_id, skill_name) DO UPDATE SET experience_years = EXCLUDED.experience_years
	`, userID, strings.TrimSpace(req.SkillName), req.ExperienceYears)
	if err != nil {
		middleware.WriteError(w, http.StatusInternalServerError, "Failed to save skill")
		return
	}
	middleware.WriteSuccess(w, http.StatusCreated, req, "Skill saved")
}
