package pi

import "testing"

func TestBundledCatalog(t *testing.T) {
	models, err := Models()
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, m := range models {
		if m.Provider == "" || m.Model == "" || m.ContextWindow <= 0 {
			t.Fatalf("invalid catalog entry %+v", m)
		}
		seen[m.Protocol] = true
	}
	for _, protocol := range []string{"responses", "chat_completions", "messages"} {
		if !seen[protocol] {
			t.Fatal("missing", protocol)
		}
	}
}
