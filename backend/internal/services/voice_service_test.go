package services

import (
	"context"
	"testing"
	"time"
)

func TestVoiceServiceDeterministic(t *testing.T) {
	vs := NewVoiceService("", "")
	now := time.Date(2026, 11, 25, 18, 0, 0, 0, time.UTC)

	t.Run("english work with partial payment", func(t *testing.T) {
		res := vs.Process(context.Background(), "I worked today from 8 AM to 5 PM. My daily wage is 600 rupees, and I received 400 rupees.", "en", now)
		if res.Intent != "record_work" {
			t.Fatalf("expected record_work, got %s", res.Intent)
		}
		if res.Entities.AgreedWage != 600 || res.Entities.AmountReceived != 400 || res.Entities.Outstanding != 200 {
			t.Fatalf("unexpected amounts: %+v", res.Entities)
		}
		if res.Entities.StartTime != "08:00" || res.Entities.EndTime != "17:00" {
			t.Fatalf("unexpected times: %s - %s", res.Entities.StartTime, res.Entities.EndTime)
		}
	})

	t.Run("payment received command", func(t *testing.T) {
		res := vs.Process(context.Background(), "My contractor paid me 2,000 rupees", "en", now)
		if res.Intent != "record_payment" || res.Entities.Amount != 2000 {
			t.Fatalf("expected record_payment 2000, got %s (%d)", res.Intent, res.Entities.Amount)
		}
	})

	t.Run("advance command", func(t *testing.T) {
		res := vs.Process(context.Background(), "I received an advance of 1,000 rupees", "en", now)
		if res.Intent != "record_advance" || res.Entities.Amount != 1000 {
			t.Fatalf("expected record_advance 1000, got %s (%d)", res.Intent, res.Entities.Amount)
		}
	})

	t.Run("pending query command", func(t *testing.T) {
		res := vs.Process(context.Background(), "How much money is pending?", "en", now)
		if res.Intent != "query_pending" {
			t.Fatalf("expected query_pending, got %s", res.Intent)
		}
	})

	t.Run("telugu language detection and clarification when wage missing", func(t *testing.T) {
		res := vs.Process(context.Background(), "నేను నిన్న పని చేశాను", "te", now)
		if res.DetectedLanguage != "te" {
			t.Fatalf("expected te, got %s", res.DetectedLanguage)
		}
		if !res.NeedsClarify {
			t.Fatalf("expected clarification when wage is missing")
		}
	})

	t.Run("telugu natural work with reversed wage and received", func(t *testing.T) {
		res := vs.Process(context.Background(), "నేను ఈరోజు 8 నుండి 5 వరకు పని చేశాను 600 రూపాయలు కూలీ 400 ఇచ్చారు", "te", now)
		if res.Intent != "record_work" || res.Entities.AgreedWage != 600 || res.Entities.AmountReceived != 400 || res.Entities.Outstanding != 200 {
			t.Fatalf("unexpected telugu extraction: %+v", res.Entities)
		}
	})

	t.Run("hindi natural work with two numbers", func(t *testing.T) {
		res := vs.Process(context.Background(), "मैंने आज काम किया 700 रुपये 500 मिले", "hi", now)
		if res.Intent != "record_work" || res.Entities.AgreedWage != 700 || res.Entities.AmountReceived != 500 || res.Entities.Outstanding != 200 {
			t.Fatalf("unexpected hindi extraction: %+v", res.Entities)
		}
	})
}
