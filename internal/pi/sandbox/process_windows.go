package sandbox

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"unicode/utf16"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Values from processthreadsapi.h missing in x/sys/windows.
const (
	securityCapabilitiesAttribute = 0x00020009
	jobListAttribute              = 0x0002000d
)

type securityCapabilities struct {
	// AppContainerSid identifies this private extraction directory.
	AppContainerSid *windows.SID
	// Capabilities stays nil. In particular the worker has no network grant.
	Capabilities *windows.SIDAndAttributes
	// CapabilityCount is the length of the capability array.
	CapabilityCount uint32
	// Reserved must be zero.
	Reserved uint32
}

var userenv = windows.NewLazySystemDLL("userenv.dll")
var deriveSID = userenv.NewProc("DeriveAppContainerSidFromAppContainerName")
var createProfile = userenv.NewProc("CreateAppContainerProfile")
var deleteProfile = userenv.NewProc("DeleteAppContainerProfile")

func profileName(dir string) *uint16 {
	return windows.StringToUTF16Ptr("TermQuay." + filepath.Base(dir))
}

func Release(dir string) error {
	hr, _, _ := deleteProfile.Call(uintptr(unsafe.Pointer(profileName(dir))))
	if hr != 0 {
		return fmt.Errorf("delete Pi AppContainer: HRESULT %#x", hr)
	}
	return nil
}

func workerSID(dir string) (*windows.SID, error) {
	name := profileName(dir)
	var sid *windows.SID
	hr, _, _ := deriveSID.Call(uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(&sid)))
	if hr != 0 {
		return nil, fmt.Errorf("derive AppContainer SID: HRESULT %#x", hr)
	}
	return sid, nil
}

func Prepare(dir string) (err error) {
	name := profileName(dir)
	var sid *windows.SID
	hr, _, _ := createProfile.Call(uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(name)), 0, 0, uintptr(unsafe.Pointer(&sid)))
	if hr != 0 {
		return fmt.Errorf("create Pi AppContainer: HRESULT %#x", hr)
	}
	defer func() {
		if err != nil {
			err = errors.Join(err, Release(dir))
		}
	}()
	defer windows.FreeSid(sid)
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return err
	}
	descriptor, err := windows.SecurityDescriptorFromString("D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;" + user.User.Sid.String() + ")(A;OICI;GRGX;;;" + sid.String() + ")")
	if err != nil {
		return err
	}
	acl, _, err := descriptor.DACL()
	if err != nil {
		return err
	}
	return windows.SetNamedSecurityInfo(dir, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION|windows.PROTECTED_DACL_SECURITY_INFORMATION, nil, nil, acl, nil)
}

func Start(ctx context.Context, binary string, args []string, stdin, stdout *os.File) (func() error, error) {
	dir := filepath.Dir(binary)
	sid, err := workerSID(dir)
	if err != nil {
		return nil, err
	}
	defer windows.FreeSid(sid)
	caps := securityCapabilities{AppContainerSid: sid}
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return nil, err
	}
	started := false
	defer func() {
		if !started {
			windows.CloseHandle(job)
		}
	}()
	var limits windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION
	limits.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_ACTIVE_PROCESS | windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | windows.JOB_OBJECT_LIMIT_PROCESS_MEMORY
	limits.BasicLimitInformation.ActiveProcessLimit = 1
	limits.ProcessMemoryLimit = 256 << 20
	if _, err = windows.SetInformationJobObject(job, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&limits)), uint32(unsafe.Sizeof(limits))); err != nil {
		return nil, err
	}
	attrs, err := windows.NewProcThreadAttributeList(3)
	if err != nil {
		return nil, err
	}
	defer attrs.Delete()
	if err = attrs.Update(securityCapabilitiesAttribute, unsafe.Pointer(&caps), unsafe.Sizeof(caps)); err != nil {
		return nil, err
	}
	if err = attrs.Update(jobListAttribute, unsafe.Pointer(&job), unsafe.Sizeof(job)); err != nil {
		return nil, err
	}
	var handles [2]windows.Handle
	self := windows.CurrentProcess()
	for i, f := range []*os.File{stdin, stdout} {
		if err = windows.DuplicateHandle(self, windows.Handle(f.Fd()), self, &handles[i], 0, true, windows.DUPLICATE_SAME_ACCESS); err != nil {
			return nil, err
		}
		defer windows.CloseHandle(handles[i])
	}
	if err = attrs.Update(windows.PROC_THREAD_ATTRIBUTE_HANDLE_LIST, unsafe.Pointer(&handles[0]), unsafe.Sizeof(handles)); err != nil {
		return nil, err
	}
	var si windows.StartupInfoEx
	si.Cb = uint32(unsafe.Sizeof(si))
	si.Flags = windows.STARTF_USESTDHANDLES
	si.StdInput, si.StdOutput = handles[0], handles[1]
	si.ProcThreadAttributeList = attrs.List()
	app, err := windows.UTF16PtrFromString(binary)
	if err != nil {
		return nil, err
	}
	command, err := windows.UTF16PtrFromString(windows.ComposeCommandLine(append([]string{binary}, args...)))
	if err != nil {
		return nil, err
	}
	cwd, err := windows.UTF16PtrFromString(dir)
	if err != nil {
		return nil, err
	}
	// Windows redirects these three entries to the disposable AppContainer profile.
	env := utf16.Encode([]rune("DO_NOT_TRACK=1\x00LOCALAPPDATA=" + os.Getenv("LOCALAPPDATA") + "\x00SystemRoot=" + os.Getenv("SystemRoot") + "\x00TEMP=" + dir + "\x00TMP=" + dir + "\x00\x00"))
	flags := uint32(windows.EXTENDED_STARTUPINFO_PRESENT | windows.CREATE_NO_WINDOW | windows.CREATE_UNICODE_ENVIRONMENT)
	var proc windows.ProcessInformation
	if err = ctx.Err(); err != nil {
		return nil, err
	}
	if err = windows.CreateProcess(app, command, nil, nil, true, flags, &env[0], cwd, &si.StartupInfo, &proc); err != nil {
		return nil, fmt.Errorf("start Pi AppContainer: %w", err)
	}
	started = true
	windows.CloseHandle(proc.Thread)
	stopped := make(chan struct{})
	stop := context.AfterFunc(ctx, func() {
		windows.CloseHandle(job)
		close(stopped)
	})
	return func() error {
		defer windows.CloseHandle(proc.Process)
		_, err := windows.WaitForSingleObject(proc.Process, windows.INFINITE)
		if stop() {
			windows.CloseHandle(job)
		} else {
			<-stopped
		}
		if err != nil {
			return err
		}
		var status uint32
		if err = windows.GetExitCodeProcess(proc.Process, &status); err != nil {
			return err
		}
		if status != 0 {
			return fmt.Errorf("Pi exited with status %#x", status)
		}
		return nil
	}, nil
}
