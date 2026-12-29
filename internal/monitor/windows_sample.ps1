param([bool]$capacity=$true)
$os=Get-CimInstance Win32_OperatingSystem -Property Caption,TotalVisibleMemorySize,FreePhysicalMemory,LastBootUpTime
$sample=@{
    system=$os.Caption
    uptime=[long]((Get-Date)-$os.LastBootUpTime).TotalSeconds
    memory_total=$os.TotalVisibleMemorySize*1024
    memory_available=$os.FreePhysicalMemory*1024
    system_drive=$env:SystemDrive
    warnings=@()
}
try {
    $cpu=Get-CimInstance Win32_PerfRawData_PerfOS_Processor -Filter "Name='_Total'"
    $sample.idle=$cpu.PercentProcessorTime
    $sample.total=$cpu.Timestamp_Sys100NS
} catch { $sample.warnings+="CPU: $($_.Exception.Message)" }
try {
    $sample.network=@(Get-CimInstance Win32_PerfRawData_Tcpip_NetworkInterface | Select-Object -First 257 | ForEach-Object {
        @{name=$_.Name;read=$_.BytesReceivedPersec;write=$_.BytesSentPersec}
    })
} catch { $sample.warnings+="Network: $($_.Exception.Message)" }
try {
    $sample.disks=@(Get-CimInstance Win32_PerfRawData_PerfDisk_PhysicalDisk | Where-Object Name -ne '_Total' | Select-Object -First 257 | ForEach-Object {
        @{name=$_.Name;read=$_.DiskReadBytesPersec;write=$_.DiskWriteBytesPersec}
    })
} catch { $sample.warnings+="Disk: $($_.Exception.Message)" }
if ($capacity) {
    try {
        $sample.volumes=@(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
            @{source=$_.DeviceID;target=$_.DeviceID;type=$_.FileSystem;size=$_.Size;available=$_.FreeSpace}
        })
    } catch { $sample.capacity_error=$_.Exception.Message }
}
$sample | ConvertTo-Json -Compress -Depth 4
