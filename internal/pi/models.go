package pi

import "encoding/json"

type Model struct {
	// Provider identifies the catalog source.
	Provider string `json:"provider"`
	// Model is the exact provider model ID.
	Model string `json:"model"`
	// Protocol is the matching TermQuay protocol adapter.
	Protocol string `json:"protocol"`
	// ContextWindow is the provider's catalog limit in tokens.
	ContextWindow int `json:"context_window"`
	// Reasoning indicates support in the pinned Pi catalog.
	Reasoning bool `json:"reasoning"`
}

func Models() ([]Model, error) {
	b, err := assets.ReadFile("catalog/models.json")
	if err != nil {
		return nil, err
	}
	var models []Model
	err = json.Unmarshal(b, &models)
	return models, err
}
