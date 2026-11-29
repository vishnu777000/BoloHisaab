package models

import "time"

type User struct {
	ID                      string                 `json:"id"`
	Name                    string                 `json:"name"`
	Phone                   string                 `json:"phone"`
	Email                   string                 `json:"email,omitempty"`
	Role                    string                 `json:"role"`
	PreferredLanguage       string                 `json:"preferred_language"`
	WorkType                string                 `json:"work_type"`
	Location                string                 `json:"location"`
	DefaultDailyWage        int64                  `json:"default_daily_wage"`
	HasPIN                  bool                   `json:"has_pin"`
	NotificationPreferences map[string]interface{} `json:"notification_preferences"`
	CreatedAt               time.Time              `json:"created_at"`
}

type Employer struct {
	ID        string    `json:"id"`
	UserID    string    `json:"user_id"`
	Name      string    `json:"name"`
	Contact   string    `json:"contact"`
	Location  string    `json:"location"`
	CreatedAt time.Time `json:"created_at"`
}

type WorkEntry struct {
	ID                 string    `json:"id"`
	UserID             string    `json:"user_id"`
	EmployerID         *string   `json:"employer_id"`
	EmployerName       *string   `json:"employer_name,omitempty"`
	ClientSyncID       *string   `json:"client_sync_id,omitempty"`
	WorkDate           string    `json:"work_date"`
	StartTime          string    `json:"start_time"`
	EndTime            string    `json:"end_time"`
	BreakDurationMins  int       `json:"break_duration"`
	WorkingHours       float64   `json:"working_hours"`
	WageType           string    `json:"wage_type"`
	AgreedWage         int64     `json:"agreed_wage"`
	PaidAmount         int64     `json:"paid_amount"`
	PendingAmount      int64     `json:"pending_amount"`
	Status             string    `json:"status"`
	VerificationStatus string    `json:"verification_status"`
	Notes              string    `json:"notes"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

type Payment struct {
	ID                 string    `json:"id"`
	UserID             string    `json:"user_id"`
	EmployerID         *string   `json:"employer_id"`
	EmployerName       *string   `json:"employer_name,omitempty"`
	ClientSyncID       *string   `json:"client_sync_id,omitempty"`
	Amount             int64     `json:"amount"`
	PaymentDate        string    `json:"payment_date"`
	PaymentMethod      string    `json:"payment_method"`
	PaymentType        string    `json:"payment_type"`
	Notes              string    `json:"notes"`
	VerificationStatus string    `json:"verification_status"`
	CreatedAt          time.Time `json:"created_at"`
}

type Advance struct {
	ID              string    `json:"id"`
	UserID          string    `json:"user_id"`
	EmployerID      *string   `json:"employer_id"`
	EmployerName    *string   `json:"employer_name,omitempty"`
	Amount          int64     `json:"amount"`
	AdvanceDate     string    `json:"advance_date"`
	Purpose         string    `json:"purpose"`
	RepaidAmount    int64     `json:"repaid_amount"`
	RepaymentStatus string    `json:"repayment_status"`
	CreatedAt       time.Time `json:"created_at"`
}

type Acknowledgement struct {
	ID                    string     `json:"id"`
	UserID                string     `json:"user_id"`
	WorkEntryID           *string    `json:"work_entry_id"`
	PaymentID             *string    `json:"payment_id"`
	EmployerID            *string    `json:"employer_id"`
	EmployerName          *string    `json:"employer_name,omitempty"`
	AcknowledgementStatus string     `json:"acknowledgement_status"`
	Notes                 string     `json:"notes"`
	AcknowledgedAt        *time.Time `json:"acknowledged_at"`
	CreatedAt             time.Time  `json:"created_at"`
}

type Notification struct {
	ID        string    `json:"id"`
	UserID    string    `json:"user_id"`
	Type      string    `json:"type"`
	Title     string    `json:"title"`
	Message   string    `json:"message"`
	IsRead    bool      `json:"is_read"`
	CreatedAt time.Time `json:"created_at"`
}
