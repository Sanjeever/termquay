package app

import (
	"encoding/json"
	"strings"

	"github.com/Sanjeever/termquay/internal/ai"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/Sanjeever/termquay/internal/pi"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type AISettings struct {
	// Profiles contains displayable metadata without saved credentials.
	Profiles map[string]AIProfile `json:"profiles,omitempty"`
	// Effort overrides provider reasoning on supported models.
	Effort                string `json:"effort,omitempty"`
	Enabled               bool   `json:"enabled"`
	Protocol              string `json:"protocol"`
	Endpoint              string `json:"endpoint"`
	Model                 string `json:"model"`
	HasAPIKey             bool   `json:"has_api_key"`
	ConfirmExec           bool   `json:"confirm_exec"`
	RequestTimeoutMinutes int    `json:"request_timeout_minutes"`
}

type AIProfile struct {
	// Protocol selects the provider wire format.
	Protocol string `json:"protocol"`
	// Endpoint is the complete model URL.
	Endpoint string `json:"endpoint"`
	// Model identifies this provider's deployment.
	Model string `json:"model"`
	// HasAPIKey indicates a saved credential without exposing it.
	HasAPIKey bool `json:"has_api_key"`
	// Effort selects explicit model reasoning.
	Effort string `json:"effort,omitempty"`
	// RequestTimeoutMinutes bounds a single provider operation.
	RequestTimeoutMinutes int `json:"request_timeout_minutes"`
}

type AISettingsUpdate struct {
	// Profile selects a named endpoint, empty updates global settings.
	Profile string `json:"profile,omitempty"`
	// RemoveProfile explicitly deletes the named endpoint.
	RemoveProfile bool `json:"remove_profile,omitempty"`
	// Effort selects a supported reasoning level.
	Effort                string `json:"effort,omitempty"`
	Enabled               bool   `json:"enabled"`
	Protocol              string `json:"protocol"`
	Endpoint              string `json:"endpoint"`
	Model                 string `json:"model"`
	APIKeyAction          string `json:"api_key_action"`
	APIKey                string `json:"api_key"`
	ConfirmExec           bool   `json:"confirm_exec"`
	RequestTimeoutMinutes *int   `json:"request_timeout_minutes,omitempty"`
}

func init() { application.RegisterEvent[AISettings]("ai:settings-changed") }

func (a *AppService) aiConfig() (ai.Config, error) {
	a.storeMu.Lock()
	defer a.storeMu.Unlock()
	return a.aiConfigLocked()
}

func (a *AppService) aiConfigLocked() (ai.Config, error) {
	c := ai.DefaultConfig()
	if a.appLocked.Load() {
		return c, appmessage.New("backend:applicationLocked", "应用已锁定")
	}
	if err := a.openStorage(); err != nil {
		return c, err
	}
	value, err := a.store.SecretSetting("ai_config")
	if err == nil && value != "" {
		err = json.Unmarshal([]byte(value), &c)
	}
	return c, err
}

func aiSettingsView(c ai.Config) AISettings {
	profiles := make(map[string]AIProfile, len(c.Profiles))
	for name, p := range c.Profiles {
		profiles[name] = AIProfile{Protocol: p.Protocol, Endpoint: p.Endpoint, Model: p.Model, HasAPIKey: p.APIKey != "", Effort: p.Effort, RequestTimeoutMinutes: int(p.RequestTimeout().Minutes())}
	}
	return AISettings{Profiles: profiles, Effort: c.Effort, Enabled: c.Enabled, Protocol: c.Protocol, Endpoint: c.Endpoint, Model: c.Model, HasAPIKey: c.APIKey != "", ConfirmExec: c.ConfirmExec, RequestTimeoutMinutes: int(c.RequestTimeout().Minutes())}
}

func (request AIStartRequest) modelConfig(base ai.Config) (ai.Config, error) {
	c, err := selectAIProfile(base, request.Profile)
	if err != nil {
		return ai.Config{}, err
	}
	if request.Effort != nil {
		c.Effort = *request.Effort
	}
	return c, c.Validate()
}

func selectAIProfile(c ai.Config, name string) (ai.Config, error) {
	if name != "" {
		p, ok := c.Profiles[name]
		if !ok {
			return ai.Config{}, appmessage.New("backend:invalidModelProfile", "模型配置无效")
		}
		p.Enabled, p.ConfirmExec = c.Enabled, c.ConfirmExec
		c = p
	}
	c.Profiles = nil
	return c, nil
}

func (a *AppService) ListAIModels() ([]pi.Model, error) {
	return pi.Models()
}

func (a *AppService) GetAISettings() (AISettings, error) {
	c, err := a.aiConfig()
	return aiSettingsView(c), err
}

func (a *AppService) SaveAISettings(update AISettingsUpdate) (AISettings, error) {
	a.aiMu.Lock()
	defer a.aiMu.Unlock()
	a.storeMu.Lock()
	defer a.storeMu.Unlock()
	c, err := a.aiConfigLocked()
	if err != nil {
		return AISettings{}, err
	}
	if update.Profile != "" {
		name := update.Profile
		old, exists := c.Profiles[name]
		if len(name) > 96 || strings.TrimSpace(name) != name || strings.ContainsAny(name, "\x00\r\n") || (!exists && (len(c.Profiles) >= 32 || update.RemoveProfile)) {
			return AISettings{}, appmessage.New("backend:invalidModelProfile", "模型配置无效")
		}
		if update.RemoveProfile {
			delete(c.Profiles, name)
		} else {
			update.Enabled = true
			p, err := updatedAIConfig(old, update)
			if err != nil {
				return AISettings{}, err
			}
			if c.Profiles == nil {
				c.Profiles = map[string]ai.Config{}
			}
			c.Profiles[name] = p
		}
	} else {
		c, err = updatedAIConfig(c, update)
	}
	if err != nil {
		return AISettings{}, err
	}
	b, err := json.Marshal(c)
	if err != nil {
		return AISettings{}, err
	}
	if err := a.store.SetSecretSetting("ai_config", string(b)); err != nil {
		return AISettings{}, err
	}
	a.aiSettingsEpoch.Add(1)
	if !c.Enabled {
		a.cancelAILocked()
	}
	view := aiSettingsView(c)
	if app := application.Get(); app != nil {
		app.Event.Emit("ai:settings-changed", view)
	}
	return view, nil
}

func updatedAIConfig(c ai.Config, update AISettingsUpdate) (ai.Config, error) {
	c.Effort = update.Effort
	c.Enabled, c.Protocol, c.Endpoint, c.Model, c.ConfirmExec = update.Enabled, update.Protocol, update.Endpoint, update.Model, update.ConfirmExec
	if update.RequestTimeoutMinutes != nil {
		if *update.RequestTimeoutMinutes < 1 || *update.RequestTimeoutMinutes > ai.MaxRequestTimeoutMinutes {
			return c, appmessage.New("backend:modelTimeoutMustBeFrom1To30", "模型最长等待时间须为 1 至 30 分钟")
		}
		c.RequestTimeoutMinutes = *update.RequestTimeoutMinutes
	}
	switch update.APIKeyAction {
	case "keep":
	case "replace":
		c.APIKey = update.APIKey
	case "clear":
		c.APIKey = ""
	default:
		return c, appmessage.New("backend:invalidAPIKeyUpdateOperation", "API Key 更新方式无效")
	}
	if err := c.Validate(); err != nil {
		return c, err
	}
	return c, nil
}
