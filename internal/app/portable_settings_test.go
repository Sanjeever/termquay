package app

import (
	"encoding/json"
	"strconv"
	"testing"
)

func TestPortableShortcutCapacity(t *testing.T) {
	shortcuts := map[string]string{}
	for index := range 65 {
		shortcuts["action"+strconv.Itoa(index)] = ""
		if index != 32 && index != 64 {
			continue
		}
		data, err := json.Marshal(shortcuts)
		if err != nil {
			t.Fatal(err)
		}
		err = validatePortableUI(map[string]string{"shortcuts": string(data)})
		if index == 32 && err != nil {
			t.Fatalf("current terminal shortcut set rejected: %v", err)
		}
		if index == 64 && err == nil {
			t.Fatal("unbounded shortcut set accepted")
		}
	}
}

func TestPortableSchemes(t *testing.T) {
	base := `"theme":"system","uiFont":"system","monoFont":"system","terminalPalette":"theme"`
	for _, pair := range []struct {
		fields string
		valid  bool
	}{
		{"", true}, {`,"darkScheme":"mocha","lightScheme":"latte"`, true},
		{`,"darkScheme":"latte"`, false}, {`,"lightScheme":null`, false},
	} {
		err := validatePortableUI(map[string]string{"appearance": "{" + base + pair.fields + "}"})
		if (err == nil) != pair.valid {
			t.Fatalf("%s: %v", pair.fields, err)
		}
	}
}

func TestPortableLocalEditor(t *testing.T) {
	base := `"theme":"system","uiFont":"system","monoFont":"system","terminalPalette":"theme"`
	for _, value := range []string{`"vscode"`, `"vscode-insiders"`} {
		if err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"localEditor":` + value + "}"}); err != nil {
			t.Fatal(err)
		}
	}
	for _, value := range []string{`null`, `42`, `"https"`, `""`} {
		if err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"localEditor":` + value + "}"}); err == nil {
			t.Fatalf("accepted editor %s", value)
		}
	}
}

func TestPortableAccent(t *testing.T) {
	base := `"theme":"system","uiFont":"system","monoFont":"system","terminalPalette":"theme"`
	for _, accent := range []string{`"teal"`, `"blue"`, `"green"`, `"unknown"`, `null`} {
		err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"accent":` + accent + "}"})
		if valid := accent == `"teal"` || accent == `"blue"` || accent == `"green"`; (err == nil) != valid {
			t.Fatalf("accent %s: %v", accent, err)
		}
	}
}

func TestPortableTerminalShortcuts(t *testing.T) {
	valid := `{"nextWorkspace":"Ctrl+Tab","previousWorkspace":"Ctrl+Shift+Tab","newLocalTerminal":"Ctrl+Shift+KeyT","workspaceSearch":"Ctrl+Shift+KeyO","copy":"Ctrl+Shift+KeyC","paste":"Ctrl+Shift+KeyV","closeTab":"Ctrl+Shift+KeyW"}`
	if err := validatePortableUI(map[string]string{"shortcuts": valid}); err != nil {
		t.Fatal(err)
	}
	for _, invalid := range []string{
		`{"palette":"Mod+KeyC"}`,
		`{"palette":"Mod+Shift+KeyW"}`,
		`{"palette":"Ctrl+Tab","nextWorkspace":"Ctrl+Tab"}`,
		`{"copy":"Ctrl+Shift+KeyC","paste":"Ctrl+Shift+KeyC"}`,
	} {
		if err := validatePortableUI(map[string]string{"shortcuts": invalid}); err == nil {
			t.Fatalf("accepted invalid shortcuts %s", invalid)
		}
	}
}

func TestPortableCustomFont(t *testing.T) {
	base := `"theme":"system","uiFont":"system","monoFont":"custom","terminalPalette":"theme"`
	for _, suffix := range []string{"", `,"customMonoFont":""`, `,"customMonoFont":"JetBrainsMono Nerd Font Mono"`} {
		if err := validatePortableUI(map[string]string{"appearance": "{" + base + suffix + "}"}); err != nil {
			t.Fatal(err)
		}
	}
	for _, value := range []string{`null`, `42`, `[]`, `{}`} {
		if err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"customMonoFont":` + value + "}"}); err == nil {
			t.Fatalf("accepted invalid custom font %s", value)
		}
	}
}

func TestPortableAppearanceToggles(t *testing.T) {
	base := `"theme":"system","uiFont":"system","monoFont":"system","terminalPalette":"theme"`
	for _, field := range []string{"terminalCopyOnSelect", "compactSSH"} {
		for _, value := range []string{"true", "false"} {
			if err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"` + field + `":` + value + "}"}); err != nil {
				t.Fatal(err)
			}
		}
		for _, value := range []string{`null`, `"true"`, `1`} {
			if err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"` + field + `":` + value + "}"}); err == nil {
				t.Fatalf("accepted invalid %s preference %s", field, value)
			}
		}
	}
}

func TestPortableLocalTerminalRenderer(t *testing.T) {
	base := `"theme":"system","uiFont":"system","monoFont":"system","terminalPalette":"theme"`
	for _, value := range []string{`"dom"`, `"webgl"`} {
		if err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"localTerminalRenderer":` + value + "}"}); err != nil {
			t.Fatal(err)
		}
	}
	for _, value := range []string{`null`, `true`, `"canvas"`} {
		if err := validatePortableUI(map[string]string{"appearance": "{" + base + `,"localTerminalRenderer":` + value + "}"}); err == nil {
			t.Fatalf("accepted invalid local terminal renderer %s", value)
		}
	}
}
