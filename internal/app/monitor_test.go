package app

import (
	"context"
	"errors"
	"testing"
	"testing/synctest"
	"time"

	"github.com/Sanjeever/termquay/internal/monitor"
)

func TestMonitorSurvivesSampleFailureUntilDisconnect(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithCancel(t.Context())
		defer cancel()
		started := time.Now()
		var events []MonitorEvent
		pollMonitor(ctx, "instance", func(previous *monitor.Sample) (monitor.Sample, error) {
			n := len(events)
			if n > 3 {
				t.Fatal("collection continued after cancellation")
			}
			if elapsed := time.Since(started); elapsed != time.Duration(n)*4*time.Second {
				t.Fatalf("unexpected sample time %v", elapsed)
			}
			time.Sleep(time.Second)
			switch n {
			case 1:
				if previous == nil || previous.System != "first" {
					t.Fatal("missing baseline")
				}
				return monitor.Sample{}, errors.New("collection failed")
			case 2:
				if previous != nil {
					t.Fatal("used a stale baseline after failure")
				}
				return monitor.Sample{System: "recovered"}, nil
			case 3:
				cancel()
			}
			return monitor.Sample{System: "first"}, nil
		}, func(event MonitorEvent) { events = append(events, event) })
		if len(events) != 3 || events[0].ID != "instance" || events[1].Sample != nil || events[1].Error != "collection failed" || events[2].Sample == nil || events[2].Sample.System != "recovered" {
			t.Fatalf("unexpected history: %+v", events)
		}
	})
}
