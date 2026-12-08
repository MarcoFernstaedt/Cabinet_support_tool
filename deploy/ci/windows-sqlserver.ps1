# Prepares a SQL Server 2025 Express instance for the platform-server steps of the Windows job: installs one when the image has
# none (windows-2025 images carry no SQL Server), starts it, switches on mixed-mode sign-in and TCP on port 1433, sets sa's
# password, checks the version is 2025 or later (migrate refuses an older one, decision-log D203), and prints the owner URL.
# CI only, on a throwaway runner. The installer is Microsoft's own Express download; each file is run only if Windows accepts its
# Authenticode signature and the signer is Microsoft Corporation, and its SHA-256 is printed for the record.
param([Parameter(Mandatory)][string]$SaPassword)
$ErrorActionPreference = 'Stop'
$instance = 'SQLEXPRESS'
$minMajor = 17
# The "Download now" link for SQL Server 2025 Express on microsoft.com/sql-server/sql-server-downloads: a bootstrapper that fetches
# the Express media.
$expressUrl = 'https://go.microsoft.com/fwlink/p/?linkid=2216019&clcid=0x409&culture=en-us&country=us'
$service = "MSSQL`$$instance"
$base = 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server'
function Get-InstanceId {
    # Asked without -ErrorAction Stop: on an image with no SQL Server the key is absent, and that is an answer, not a failure.
    $names = Get-ItemProperty "$base\Instance Names\SQL" -ErrorAction SilentlyContinue
    if ($names) { $names.$instance } else { $null }
}
function Assert-Microsoft([string]$Path) {
    $sig = Get-AuthenticodeSignature -FilePath $Path
    if ($sig.Status -ne 'Valid') { throw "$Path is not validly signed ($($sig.Status))." }
    # The organization exactly, not a substring: "O=Microsoft Corporation Services" is someone else.
    $orgs = @($sig.SignerCertificate.SubjectName.Format($true) -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -like 'O=*' })
    if ($orgs.Count -ne 1 -or $orgs[0] -cne 'O=Microsoft Corporation') { throw "$Path is signed by $($sig.SignerCertificate.Subject), not Microsoft Corporation." }
    Write-Host "$Path signed by $($sig.SignerCertificate.Subject); SHA-256 $((Get-FileHash -Algorithm SHA256 $Path).Hash)."
}
function Invoke-Checked([string]$Path, [string[]]$Arguments, [string]$What, [int[]]$Success = @(0)) {
    $p = Start-Process -FilePath $Path -ArgumentList $Arguments -Wait -PassThru -NoNewWindow
    if ($Success -notcontains $p.ExitCode) { throw "$What failed (exit $($p.ExitCode))." }
    if ($p.ExitCode -ne 0) { Write-Host "$What finished with exit $($p.ExitCode) (a restart is wanted; the instance is used without one)." }
}
$id = Get-InstanceId
if (-not $id) {
    Write-Host "No SQL Server instance $instance on this image; installing SQL Server 2025 Express."
    $work = Join-Path $env:RUNNER_TEMP 'sqlexpress'
    New-Item -ItemType Directory -Force -Path $work | Out-Null
    $bootstrapper = Join-Path $work 'SQL2025-SSEI-Expr.exe'
    Invoke-WebRequest -Uri $expressUrl -OutFile $bootstrapper -UseBasicParsing
    Assert-Microsoft $bootstrapper
    Invoke-Checked $bootstrapper @('/ACTION=Download', "/MEDIAPATH=`"$work`"", '/MEDIATYPE=Core', '/QUIET') 'Downloading the Express media'
    $media = Get-ChildItem $work -Filter 'SQLEXPR*.exe' | Select-Object -First 1
    if (-not $media) { throw "The bootstrapper left no SQLEXPR package in $work." }
    Assert-Microsoft $media.FullName
    $setupDir = Join-Path $work 'setup'
    Invoke-Checked $media.FullName @('/q', "/x:`"$setupDir`"") 'Extracting the Express media'
    $setup = Join-Path $setupDir 'SETUP.EXE'
    Assert-Microsoft $setup
    Invoke-Checked $setup @('/Q', '/ACTION=Install', '/FEATURES=SQLENGINE', "/INSTANCENAME=$instance", '/IACCEPTSQLSERVERLICENSETERMS',
        '/UPDATEENABLED=False', "/SQLSYSADMINACCOUNTS=`"$env:USERDOMAIN\$env:USERNAME`" `"BUILTIN\Administrators`"") 'Installing SQL Server 2025 Express' @(0, 3010)
    $id = Get-InstanceId
    if (-not $id) { throw "SQL Server 2025 Express installed, but there is still no instance named $instance." }
}
Write-Host "SQL Server instance $instance ($id)."
Set-ItemProperty "$base\$id\MSSQLServer" -Name LoginMode -Value 2                       # mixed mode
$tcp = "$base\$id\MSSQLServer\SuperSocketNetLib\Tcp"
Set-ItemProperty $tcp -Name Enabled -Value 1
Set-ItemProperty "$tcp\IPAll" -Name TcpDynamicPorts -Value ''
Set-ItemProperty "$tcp\IPAll" -Name TcpPort -Value '1433'
Set-Service $service -StartupType Automatic
Restart-Service $service -Force
# Windows authentication (this runner's administrator) sets sa's password and enables it.
$sqlcmd = (Get-Command sqlcmd -ErrorAction SilentlyContinue).Source
if (-not $sqlcmd) { throw 'sqlcmd is not on this runner, so sa cannot be set up with Windows authentication.' }
for ($i = 0; $i -lt 30; $i++) { & $sqlcmd -S ".\$instance" -E -Q 'SELECT 1' -b -o NUL; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 2 }
& $sqlcmd -S ".\$instance" -E -b -Q "ALTER LOGIN sa ENABLE; ALTER LOGIN sa WITH PASSWORD = N'$SaPassword', CHECK_POLICY = OFF"
if ($LASTEXITCODE -ne 0) { throw 'Could not set up sa.' }
$major = (& $sqlcmd -S ".\$instance" -E -b -h -1 -W -Q "SET NOCOUNT ON; SELECT CAST(SERVERPROPERTY('ProductMajorVersion') AS int)" | Where-Object { $_ -match '^\d+$' } | Select-Object -First 1)
if (-not $major -or [int]$major -lt $minMajor) { throw "SQL Server instance $instance reports version $major; the platform needs $minMajor (SQL Server 2025) or later." }
Write-Host "SQL Server version $major."
"sqlserver://sa:$([uri]::EscapeDataString($SaPassword))@localhost:1433/cabinet?trustServerCertificate=true"
