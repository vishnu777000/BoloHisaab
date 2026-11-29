package services

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

const DemoPhone = "9999999999"
const DemoPassword = "demo1234"

func EnsureDemoUser(ctx context.Context, pool *pgxpool.Pool) (string, error) {
	var userID string
	err := pool.QueryRow(ctx, `SELECT id FROM users WHERE phone = $1`, DemoPhone).Scan(&userID)
	if err == nil {
		return userID, nil
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(DemoPassword), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}

	err = pool.QueryRow(ctx, `
		INSERT INTO users (name, phone, password_hash, preferred_language, work_type, location, default_daily_wage)
		VALUES ('Ramesh', $1, $2, 'te', 'Construction', 'Hyderabad', 600)
		RETURNING id
	`, DemoPhone, string(hash)).Scan(&userID)
	if err != nil {
		return "", err
	}

	if err := SeedDemoData(ctx, pool, userID); err != nil {
		return "", err
	}
	return userID, nil
}

func SeedDemoData(ctx context.Context, pool *pgxpool.Pool, userID string) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Clear existing demo user records for clean reset
	for _, q := range []string{
		`DELETE FROM notifications WHERE user_id = $1`,
		`DELETE FROM voice_sessions WHERE user_id = $1`,
		`DELETE FROM audit_logs WHERE user_id = $1`,
		`DELETE FROM acknowledgements WHERE user_id = $1`,
		`DELETE FROM advances WHERE user_id = $1`,
		`DELETE FROM payments WHERE user_id = $1`,
		`DELETE FROM work_entries WHERE user_id = $1`,
		`DELETE FROM employers WHERE user_id = $1`,
	} {
		if _, err := tx.Exec(ctx, q, userID); err != nil {
			return err
		}
	}

	var emp1, emp2, emp3 string
	if err := tx.QueryRow(ctx, `INSERT INTO employers (user_id, name, contact, location) VALUES ($1, 'Rajesh Constructions', '9848011223', 'Madhapur, Hyderabad') RETURNING id`, userID).Scan(&emp1); err != nil {
		return err
	}
	if err := tx.QueryRow(ctx, `INSERT INTO employers (user_id, name, contact, location) VALUES ($1, 'Sai Builders', '9848044556', 'Gachibowli, Hyderabad') RETURNING id`, userID).Scan(&emp2); err != nil {
		return err
	}
	if err := tx.QueryRow(ctx, `INSERT INTO employers (user_id, name, contact, location) VALUES ($1, 'Krishna Projects', '9848077889', 'Kukatpally, Hyderabad') RETURNING id`, userID).Scan(&emp3); err != nil {
		return err
	}

	now := time.Now()
	// Compute Monday, Tuesday, Wednesday of current week (or recent 3 days)
	offsetToMon := (int(now.Weekday()) + 6) % 7
	monday := now.AddDate(0, 0, -offsetToMon)
	tuesday := monday.AddDate(0, 0, 1)
	wednesday := monday.AddDate(0, 0, 2)

	type sampleWork struct {
		date   time.Time
		empID  string
		wage   int64
		paid   int64
		status string
		verif  string
		notes  string
	}

	samples := []sampleWork{
		// Exact spec: Monday ₹600 agreed, ₹400 received, ₹200 pending
		{monday, emp1, 600, 400, "partial", "worker_reported", "Monday - Slab centering work"},
		// Tuesday ₹600 agreed, ₹600 received, ₹0 pending
		{tuesday, emp1, 600, 600, "paid", "employer_confirmed", "Tuesday - Pillar concreting"},
		// Wednesday ₹600 agreed, ₹0 received, ₹600 pending
		{wednesday, emp2, 600, 0, "pending", "worker_reported", "Wednesday - Brick masonry"},
		// Prior week history for rich analytics
		{monday.AddDate(0, 0, -7), emp2, 650, 650, "paid", "employer_confirmed", "Foundation work"},
		{monday.AddDate(0, 0, -6), emp2, 650, 650, "paid", "employer_confirmed", "Plastering"},
		{monday.AddDate(0, 0, -5), emp3, 600, 300, "partial", "worker_reported", "Site excavation"},
		{monday.AddDate(0, 0, -4), emp3, 700, 700, "paid", "employer_confirmed", "Overtime concreting"},
		{monday.AddDate(0, 0, -3), emp1, 600, 600, "paid", "employer_confirmed", "Curing and finishing"},
	}

	var firstEntryID, secondEntryID string
	for i, s := range samples {
		var entryID string
		err := tx.QueryRow(ctx, `
			INSERT INTO work_entries (user_id, employer_id, work_date, start_time, end_time, break_duration_mins, working_hours, wage_type, agreed_wage, status, verification_status, notes)
			VALUES ($1, $2, $3, '08:00', '17:00', 60, 8.0, 'daily', $4, $5, $6, $7)
			RETURNING id
		`, userID, s.empID, s.date.Format("2006-01-02"), s.wage, s.status, s.verif, s.notes).Scan(&entryID)
		if err != nil {
			return err
		}
		if i == 0 {
			firstEntryID = entryID
		}
		if i == 1 {
			secondEntryID = entryID
		}

		if s.paid > 0 {
			var payID string
			err = tx.QueryRow(ctx, `
				INSERT INTO payments (user_id, employer_id, amount, payment_date, payment_method, payment_type, notes, verification_status)
				VALUES ($1, $2, $3, $4, 'cash', 'wage', $5, $6)
				RETURNING id
			`, userID, s.empID, s.paid, s.date.Format("2006-01-02"), fmt.Sprintf("Payment for %s", s.notes), s.verif).Scan(&payID)
			if err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, `
				INSERT INTO payment_allocations (payment_id, work_entry_id, allocated_amount)
				VALUES ($1, $2, $3)
			`, payID, entryID, s.paid); err != nil {
				return err
			}
		}
	}

	// Advances tracked separately
	if _, err := tx.Exec(ctx, `
		INSERT INTO advances (user_id, employer_id, amount, advance_date, purpose, repaid_amount, repayment_status)
		VALUES ($1, $2, 1000, $3, 'Family medical expense', 0, 'pending')
	`, userID, emp1, monday.AddDate(0, 0, -5).Format("2006-01-02")); err != nil {
		return err
	}

	// Acknowledgements
	if _, err := tx.Exec(ctx, `
		INSERT INTO acknowledgements (user_id, work_entry_id, employer_id, acknowledgement_status, notes, acknowledged_at)
		VALUES ($1, $2, $3, 'confirmed', 'Hours and wage verified by site supervisor', NOW())
	`, userID, secondEntryID, emp1); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO acknowledgements (user_id, work_entry_id, employer_id, acknowledgement_status, notes)
		VALUES ($1, $2, $3, 'pending', 'Awaiting contractor confirmation for Monday')
	`, userID, firstEntryID, emp1); err != nil {
		return err
	}

	// Notifications
	if _, err := tx.Exec(ctx, `
		INSERT INTO notifications (user_id, type, title, message)
		VALUES
			($1, 'payment_reminder', 'Pending Wage Balance', 'You have ₹800 pending for this week across your sites.'),
			($1, 'acknowledgement', 'Employer Confirmed', 'Rajesh Constructions confirmed your Tuesday work entry of ₹600.')
	`, userID); err != nil {
		return err
	}

	return tx.Commit(ctx)
}
