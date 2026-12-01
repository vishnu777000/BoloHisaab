package handlers

import "testing"

func TestIsValidDisputeStatus(t *testing.T) {
	valid := []string{"open", "under_review", "awaiting_employer_response", "awaiting_worker_response", "resolved", "closed"}
	for _, s := range valid {
		if !IsValidDisputeStatus(s) {
			t.Fatalf("expected %s to be valid", s)
		}
	}
	if IsValidDisputeStatus("archived_illegally") {
		t.Fatal("expected invalid status to be rejected")
	}
}
