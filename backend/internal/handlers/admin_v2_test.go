package handlers

import "testing"

func TestValidatePermanentDeleteInput(t *testing.T) {
	if !ValidatePermanentDeleteInput("u-123", "u-123", "GDPR erasure request", "Secret123") {
		t.Fatal("expected valid delete input to pass")
	}
	if ValidatePermanentDeleteInput("u-123", "u-999", "GDPR erasure request", "Secret123") {
		t.Fatal("expected mismatched confirmation ID to fail")
	}
	if ValidatePermanentDeleteInput("u-123", "u-123", "no", "Secret123") {
		t.Fatal("expected short reason to fail")
	}
	if ValidatePermanentDeleteInput("u-123", "u-123", "GDPR erasure request", "") {
		t.Fatal("expected empty admin password to fail")
	}
}
