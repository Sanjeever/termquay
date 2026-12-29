package app

import (
	"encoding/json"
	"errors"
	"regexp"
	"runtime"
	"slices"
	"strings"

	"github.com/Sanjeever/termquay/internal/backup"
	appmessage "github.com/Sanjeever/termquay/internal/message"
)

func validatePortableUI(values map[string]string) error {
	for key, value := range values {
		if len(value) > 16<<10 {
			return appmessage.New("backend:portableInterfaceSettingsExceed16KiB", "可迁移界面设置超过 16 KiB")
		}
		switch key {
		case "appearance":
			var settings map[string]json.RawMessage
			if err := json.Unmarshal([]byte(value), &settings); err != nil || settings == nil {
				return appmessage.New("backend:invalidAppearanceSettings", "外观设置无效")
			}
			for field, options := range map[string]string{"theme": "dark|light|system", "uiFont": "geist|system|yahei|pingfang", "monoFont": "geist|system|cascadia|consolas|jetbrains|custom", "terminalPalette": "theme|dark|light|one-dark|tokyo-night"} {
				var selected string
				if err := json.Unmarshal(settings[field], &selected); err != nil || !slices.Contains(strings.Split(options, "|"), selected) {
					return appmessage.New("backend:invalidAppearanceSettingsField", "外观设置字段无效")
				}
			}
			for field, options := range map[string][]string{
				"darkScheme":  {"termquay", "graphite", "nord", "tokyo-night", "mocha", "gruvbox"},
				"lightScheme": {"termquay", "latte", "gruvbox-light"},
			} {
				if raw, ok := settings[field]; ok {
					var selected string
					if err := json.Unmarshal(raw, &selected); err != nil || !slices.Contains(options, selected) {
						return appmessage.New("backend:invalidAppearanceSettingsField", "外观设置字段无效")
					}
				}
			}
			if raw, ok := settings["customMonoFont"]; ok {
				var family *string
				if err := json.Unmarshal(raw, &family); err != nil || family == nil {
					return appmessage.New("backend:invalidAppearanceSettingsField", "外观设置字段无效")
				}
			}
			if raw, ok := settings["accent"]; ok {
				var accent string
				if err := json.Unmarshal(raw, &accent); err != nil || !slices.Contains([]string{"teal", "blue", "green"}, accent) {
					return appmessage.New("backend:invalidAppearanceSettingsField", "外观设置字段无效")
				}
			}
			if raw, ok := settings["terminalLogHighlight"]; ok {
				var enabled bool
				if err := json.Unmarshal(raw, &enabled); err != nil {
					return appmessage.New("backend:invalidLogHighlightingSettings", "日志高亮设置无效")
				}
			}
			for _, field := range []string{"terminalCopyOnSelect", "compactSSH"} {
				if raw, ok := settings[field]; ok {
					var enabled *bool
					if err := json.Unmarshal(raw, &enabled); err != nil || enabled == nil {
						return appmessage.New("backend:invalidAppearanceSettingsField", "外观设置字段无效")
					}
				}
			}
			if raw, ok := settings["language"]; ok {
				var language string
				if err := json.Unmarshal(raw, &language); err != nil || !slices.Contains([]string{"auto", "zh-CN", "en"}, language) {
					return errors.New("Invalid language preference")
				}
			}
			if raw, ok := settings["localEditor"]; ok {
				var editor string
				if err := json.Unmarshal(raw, &editor); err != nil || !slices.Contains([]string{"vscode", "vscode-insiders"}, editor) {
					return appmessage.New("backend:unsupportedLocalEditor", "Unsupported local editor")
				}
			}
			for _, field := range []string{"terminalRenderer", "localTerminalRenderer"} {
				if raw, ok := settings[field]; ok {
					var renderer string
					if err := json.Unmarshal(raw, &renderer); err != nil || !slices.Contains([]string{"dom", "webgl"}, renderer) {
						return appmessage.New("backend:invalidTerminalRendererSettings", "终端渲染设置无效")
					}
				}
			}
			if raw, ok := settings["uiZoom"]; ok {
				var zoom float64
				if err := json.Unmarshal(raw, &zoom); err != nil || !slices.Contains([]float64{1, 1.1, 1.25, 1.5, 1.75, 2}, zoom) {
					return appmessage.New("backend:invalidInterfaceZoomSettings", "界面缩放设置无效")
				}
			}
		case "shortcuts":
			var shortcuts map[string]string
			if err := json.Unmarshal([]byte(value), &shortcuts); err != nil || shortcuts == nil || len(shortcuts) > 64 {
				return appmessage.New("backend:invalidShortcutSettings", "快捷键设置无效")
			}
			seen := map[string]bool{}
			reserved := regexp.MustCompile(`^Shift\+Enter$|^Mod\+(Key[ACFVXYZSWQ]|Tab|Arrow\w+)$|^(Alt\+(Tab|F4)|Mod\+Alt\+Tab|Mod\+Shift\+(KeyW|Tab))$`)
			assignedInput := map[string]string{"closeTab": "Mod+KeyW", "closeWorkspace": "Mod+Shift+KeyW", "copy": "Mod+KeyC", "paste": "Mod+KeyV", "find": "Mod+KeyF", "lineBreak": "Shift+Enter"}
			for name, shortcut := range shortcuts {
				if len(name) > 64 || len(shortcut) > 128 {
					return appmessage.New("backend:shortcutFieldTooLong", "快捷键字段过长")
				}
				if shortcut == "" || name == "commandHelp" || name == "completion" {
					continue
				}
				control := "Ctrl"
				if runtime.GOOS != "darwin" {
					shortcut = strings.Replace(shortcut, "Ctrl+", "Mod+", 1)
					control = "Mod"
				}
				workspaceTab := name == "nextWorkspace" && shortcut == control+"+Tab" || name == "previousWorkspace" && shortcut == control+"+Shift+Tab"
				controlClose := name == "closeTab" && shortcut == control+"+Shift+KeyW"
				if reserved.MatchString(shortcut) && assignedInput[name] != shortcut && !workspaceTab && !controlClose {
					return appmessage.New("backend:duplicateShortcutOrReservedSystemInputCombination", "快捷键重复或占用了系统和输入组件保留组合")
				}
				if seen[shortcut] {
					return appmessage.New("backend:duplicateShortcutOrReservedSystemInputCombination", "快捷键重复或占用了系统和输入组件保留组合")
				}
				seen[shortcut] = true
			}
		default:
			return appmessage.New("backend:portableSettingsContainAnUnknownField", "可迁移设置包含未知字段")
		}
	}
	return nil
}

func (a *AppService) portableUI() (map[string]string, error) {
	if err := a.openStorage(); err != nil {
		return nil, err
	}
	value, err := a.store.Setting("portable_ui")
	if err != nil {
		return nil, err
	}
	settings := map[string]string{}
	if value != "" {
		if err := json.Unmarshal([]byte(value), &settings); err != nil {
			return nil, err
		}
	}
	return settings, validatePortableUI(settings)
}

func (a *AppService) GetPortableUI() (map[string]string, error) {
	a.storeMu.Lock()
	defer a.storeMu.Unlock()
	return a.portableUI()
}

func (a *AppService) SavePortableUI(values map[string]string) error {
	if err := validatePortableUI(values); err != nil {
		return err
	}
	a.storeMu.Lock()
	defer a.storeMu.Unlock()
	if err := a.openStorage(); err != nil {
		return err
	}
	encoded, err := json.Marshal(values)
	if err != nil {
		return err
	}
	current, err := a.store.Setting("portable_ui")
	if err != nil {
		return err
	}
	if current == string(encoded) {
		return nil
	}
	return a.store.SetSetting("portable_ui", string(encoded))
}

func (a *AppService) restoreSettings(settings map[string]string) (map[string]string, map[string]string, error) {
	result, base := map[string]string{}, map[string]string{}
	ui := map[string]string{}
	for key, value := range settings {
		if key == "snippets" {
			var snippets []Snippet
			if err := json.Unmarshal([]byte(value), &snippets); err != nil {
				return nil, nil, err
			}
			if len(snippets) > 128 {
				return nil, nil, appmessage.New("backend:snapshotSnippetsExceed128Items", "快照片段超过 128 项")
			}
			seen := map[string]bool{}
			for _, snippet := range snippets {
				if snippet.ID == "" || seen[snippet.ID] || len(snippet.ID) > 128 || snippet.Name == "" || len(snippet.Name) > 128 || len(snippet.Group) > 128 || snippet.Body == "" || len(snippet.Body) > 32<<10 {
					return nil, nil, appmessage.New("backend:invalidSnapshotSnippetFields", "快照片段字段无效")
				}
				seen[snippet.ID] = true
			}
			encoded, err := a.store.SealSetting("snippets", value)
			if err != nil {
				return nil, nil, err
			}
			result["snippets"] = encoded
		} else if backup.IsWorkflowSetting(key) {
			if key == "log_view_presets" {
				encoded, err := a.store.SealSetting(key, value)
				if err != nil {
					return nil, nil, err
				}
				result[key] = encoded
			} else {
				result[key] = value
			}
		} else {
			ui[key] = value
		}
	}
	if len(ui) > 0 {
		if err := validatePortableUI(ui); err != nil {
			return nil, nil, err
		}
		current, err := a.portableUI()
		if err != nil {
			return nil, nil, err
		}
		for key, value := range ui {
			current[key] = value
		}
		encoded, err := json.Marshal(current)
		if err != nil {
			return nil, nil, err
		}
		result["portable_ui"] = string(encoded)
	}
	for key := range result {
		value, err := a.store.Setting(key)
		if err != nil {
			return nil, nil, err
		}
		base[key] = value
	}
	return result, base, nil
}
