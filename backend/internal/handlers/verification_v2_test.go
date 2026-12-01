package handlers

import "testing"

func TestValidateVerificationDecision(t *testing.T) {
	if !ValidateVerificationDecision("confirmed") {
		t.Fatal("expected confirmed to be valid")
	}
	if !ValidateVerificationDecision("disputed") {
		t.Fatal("expected disputed to be valid")
	}
	if ValidateVerificationDecision("approved_silently") {
		t.Fatal("expected arbitrary decision to be rejected")
	}
}
