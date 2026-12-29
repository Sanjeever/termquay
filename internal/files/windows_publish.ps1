# Windows PowerShell 5.1. Inputs come from a JSON record on the SSH stdin channel.
$stage=$request.stage
$target=$request.target
$data=[IO.Path]::Combine($stage,'data')
$backup=[IO.Path]::Combine($stage,'original')
$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
$reparse=[IO.FileAttributes]::ReparsePoint
function Check-Directory([string]$name) {
    for ($dir=[IO.DirectoryInfo]::new($name); $null -ne $dir; $dir=$dir.Parent) {
        if (!$dir.Exists -or ($dir.Attributes -band $reparse)) { throw "Unsafe directory: $($dir.FullName)" }
    }
}
function Check-File([string]$name) {
    if ([IO.File]::GetAttributes($name) -band ($reparse -bor [IO.FileAttributes]::Directory)) {
        throw "Expected an ordinary file: $name"
    }
}
function Check-Stage {
    Check-Directory $stage
    $acl=[IO.Directory]::GetAccessControl($stage)
    $rules=$acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if (!$acl.AreAccessRulesProtected -or $rules.Count -ne 1 -or $rules[0].IdentityReference -ne $sid -or
        $rules[0].AccessControlType -ne 'Allow' -or $rules[0].FileSystemRights -ne 'FullControl' -or
        $rules[0].InheritanceFlags -ne 'ContainerInherit,ObjectInherit') { throw "Unsafe staging ACL: $stage" }
}
function Dacl($acl) {
    # Windows may set the auto-inherited flag when it materializes the same ACEs.
    $acl.GetSecurityDescriptorSddlForm('Access') -replace '^D:(P?)AI','D:$1'
}
function Restore-Access($acl) {
    $current=[IO.File]::GetAccessControl($target)
    if ((Dacl $current) -ne (Dacl $acl)) {
        $current.SetSecurityDescriptorSddlForm($acl.GetSecurityDescriptorSddlForm('Access'),'Access')
        [IO.File]::SetAccessControl($target,$current)
        $current=[IO.File]::GetAccessControl($target)
    }
    if ((Dacl $current) -ne (Dacl $acl) -or $current.GetOwner([Security.Principal.SecurityIdentifier]) -ne $acl.GetOwner([Security.Principal.SecurityIdentifier])) {
        throw 'File permissions changed'
    }
}
if ($request.action -eq 'create') {
    Check-Directory ([IO.Path]::GetDirectoryName($stage))
    if ([IO.Directory]::Exists($stage)) { throw 'Staging directory already exists' }
    $sd=[Security.AccessControl.DirectorySecurity]::new()
    $sd.SetAccessRuleProtection($true,$false)
    $sd.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
    [void][IO.Directory]::CreateDirectory($stage,$sd)
    Check-Stage
    return
}
if ($request.action -eq 'remove' -and ![IO.Directory]::Exists($stage)) { return }
Check-Stage
if ($request.action -eq 'remove') {
    if ([IO.File]::Exists($backup)) { throw "Original retained at $backup" }
    if ([IO.File]::Exists($data)) {
        Check-File $data
        [IO.File]::Delete($data)
    }
    [IO.Directory]::Delete($stage)
    return
}
Check-File $data
if ($request.action -eq 'validate') { return }
if ($request.action -eq 'new') {
    [IO.File]::Move($data,$target)
    $access=[IO.File]::GetAccessControl($target)
    $access.SetAccessRuleProtection($false,$false)
    [IO.File]::SetAccessControl($target,$access)
    return
}
Check-File $target
if ($request.action -eq 'direct') {
    $file=[IO.File]::Open($target,'Open','ReadWrite','None')
    try {
        if ($file.Length -gt 2097152) { throw 'File exceeds editor size limit' }
        $digest=[Security.Cryptography.SHA256]::Create()
        try { $hash=[BitConverter]::ToString($digest.ComputeHash($file)).Replace('-','') }
        finally { $digest.Dispose() }
        if ($hash -ne $request.hash) { throw 'Remote file changed before direct write' }
        $file.Position=0
        $inputFile=[IO.File]::OpenRead($data)
        try { $inputFile.CopyTo($file); $file.SetLength($file.Position); $file.Flush($true) }
        finally { $inputFile.Dispose() }
    } finally { $file.Dispose() }
    return
}
if ($request.action -ne 'replace') { throw 'Invalid publication mode' }
$original=[IO.File]::GetAccessControl($target)
# An elevated OpenSSH session can create files owned by Administrators even
# when the original belongs to the signed-in user. Only adjust the staged file.
$owner=$original.GetOwner([Security.Principal.SecurityIdentifier])
$staged=[IO.File]::GetAccessControl($data)
if ($owner -ne $staged.GetOwner([Security.Principal.SecurityIdentifier])) {
    $staged.SetOwner($owner)
    [IO.File]::SetAccessControl($data,$staged)
    if ($owner -ne [IO.File]::GetAccessControl($data).GetOwner([Security.Principal.SecurityIdentifier])) {
        throw 'Replacement would change the file owner'
    }
}
if ($request.hash) {
    $stream=[IO.File]::OpenRead($target)
    try {
        if ($stream.Length -gt 2097152) { throw 'File exceeds editor size limit' }
        $digest=[Security.Cryptography.SHA256]::Create()
        try { $hash=[BitConverter]::ToString($digest.ComputeHash($stream)).Replace('-','') }
        finally { $digest.Dispose() }
        if ($hash -ne $request.hash) { throw 'Remote file changed before replacement' }
    } finally { $stream.Dispose() }
}
[IO.File]::Replace($data,$target,$backup,$false)
try { Restore-Access $original }
catch {
    [IO.File]::Replace($backup,$target,$data,$false)
    Restore-Access $original
    throw
}
[IO.File]::Delete($backup)
