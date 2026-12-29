package monitor

import (
	"testing"
	"time"
)

func TestWindowsRatesAndCapacity(t *testing.T) {
	now := time.Now()
	first, err := ParseWindows([]byte(`{"system":"Windows","memory_total":1024,"memory_available":32,"idle":100,"total":1000,"system_drive":"D:","volumes":[{"target":"D:","size":20,"available":5}],"network":[{"name":"eth","read":80,"write":15}]}`), now, nil)
	if err != nil || first.CPU != nil || first.Network[0].ReadRate != nil || first.FileSystems.Items[0].Used != 15 {
		t.Fatal(first, err)
	}
	next, err := ParseWindows([]byte(`{"system":"Windows","memory_total":1024,"memory_available":32,"idle":150,"total":1200,"network":[{"name":"eth","read":100,"write":1}]}`), now.Add(2*time.Second), &first)
	if err != nil || next.FileSystems != first.FileSystems || *next.CPU != 75 || *next.Network[0].ReadRate != 10 || next.Network[0].WriteRate != nil {
		t.Fatal(next, err)
	}
	if _, err = ParseWindows([]byte("{}"), now, nil); err == nil {
		t.Fatal("empty sample accepted")
	}
}
