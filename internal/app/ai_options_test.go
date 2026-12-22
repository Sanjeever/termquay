package app

import (
	"testing"

	"github.com/Sanjeever/termquay/internal/ai"
)

func TestAIModelOptions(t *testing.T) {
	base := ai.DefaultConfig()
	base.Enabled = true
	base.Profiles = map[string]ai.Config{"selected": {Endpoint: "https://example.invalid", Protocol: "responses", Model: "deployment", Effort: "low"}}
	r := AIStartRequest{Profile: "selected"}
	c, err := r.modelConfig(base)
	if err != nil || c.Effort != "low" || !c.ConfirmExec {
		t.Fatal(c, err)
	}
	for _, level := range []string{"high", ""} {
		r.Effort = &level
		c, err = r.modelConfig(base)
		if err != nil || c.Effort != level || base.Profiles["selected"].Effort != "low" {
			t.Fatal(c, err)
		}
	}
	invalid := "unsupported"
	r.Effort = &invalid
	if _, err = r.modelConfig(base); err == nil {
		t.Fatal("invalid override accepted")
	}
	base.Profiles["selected"] = ai.Config{Endpoint: "https://example.invalid", Protocol: "messages", Model: "deployment"}
	invalid = "high"
	if _, err = r.modelConfig(base); err == nil {
		t.Fatal("effort accepted for Messages")
	}
}
