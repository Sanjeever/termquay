package monitor

import (
	_ "embed"
	"encoding/json"
	"errors"
	"time"
)

//go:embed windows_sample.ps1
var WindowsScript string

func ParseWindows(data []byte, now time.Time, previous *Sample) (Sample, error) {
	var raw struct {
		Sample
		// Total is the system timestamp in 100 ns units.
		Total uint64 `json:"total"`
		// Idle is cumulative idle time of the aggregate CPU.
		Idle *uint64 `json:"idle"`
		// Volumes are omitted between slower capacity polls.
		Volumes []FileSystem `json:"volumes"`
		// CapacityError is independent of the core metrics.
		CapacityError string `json:"capacity_error"`
	}
	if len(data) > 256<<10 {
		return Sample{}, errors.New("oversized Windows sample")
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return Sample{}, err
	}
	s := raw.Sample
	s.Time = now
	s.CPU = nil
	s.FileSystems = nil
	if s.MemoryTotal == 0 || s.MemoryAvailable > s.MemoryTotal || s.System == "" || len(s.Network) > 256 || len(s.Disks) > 256 {
		return Sample{}, errors.New("invalid Windows counters")
	}
	if raw.Idle != nil && raw.Total != 0 {
		s.CPUTotal = raw.Total
		s.CPUIdle = *raw.Idle
	}
	if previous != nil {
		s.FileSystems = previous.FileSystems
		if s.Uptime != nil && previous.Uptime != nil && *s.Uptime < *previous.Uptime {
			previous = nil
			s.FileSystems = nil
		}
	}
	if raw.Volumes != nil || raw.CapacityError != "" {
		fs := &FileSystemSample{Time: now, Error: raw.CapacityError}
		for _, volume := range raw.Volumes {
			if volume.Target == "" || volume.Size == 0 || volume.Available > volume.Size {
				fs.Error = "Invalid Windows volume capacity"
				continue
			}
			volume.Used = volume.Size - volume.Available
			fs.Items = append(fs.Items, volume)
		}
		s.FileSystems = fs
	}
	for _, items := range [][]Counter{s.Disks, s.Network} {
		for i := range items {
			items[i].ReadRate = nil
			items[i].WriteRate = nil
		}
	}
	s.calculateRates(previous)
	if previous == nil || previous.CPUTotal == 0 {
		s.CPU = nil
	}
	return s, nil
}
