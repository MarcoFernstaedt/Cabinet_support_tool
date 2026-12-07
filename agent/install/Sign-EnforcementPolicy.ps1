<#
.SYNOPSIS
  Signs a batch of per-cabinet enforcement policies with the Admin list-signing key, on the Admin's own computer.
.DESCRIPTION
  docs/spec/09-open-decisions.md "Enforcement engine (section 5.4)". When a standard changes, the server stamps each affected cabinet's
  exact policy bytes and waits for a signature. An Admin downloads the batch from the console (the "to-sign" file, holding a
  "policies" array of { cabinetId, revision, document, fileName, stampedAt }), runs this script on it once, and uploads the
  signatures file it writes. The agents obey a policy only with a signature from a key compiled into them, so the server -- and
  anything that takes over a cabinet's network service -- cannot put a cabinet under a new standard on its own. The owner's choice
  (option A): one offline ceremony signs the whole batch; the human approves the run once, not each of thousands of cabinets.

  Each document is read and signed exactly as the server stamped it (its base64 bytes are never re-serialised). Every signature is
  checked here against the key's public half before anything is written, exactly as the server and the cabinet will check it.

  The key is one of (the same key and ceremony as the approved list):
    -KeyFile       The key file from New-ApprovedListTrust.ps1 -NewKey, kept on removable media. A passphrase-protected key asks
                   for its passphrase (or takes -Passphrase).
    -AwsKmsKeyId   AWS KMS asymmetric key (ECC_NIST_P256, SIGN_VERIFY), via the aws CLI: kms sign --message-type DIGEST.
    -AzureKeyId    Azure Key Vault / Managed HSM key (EC P-256), via the az CLI: keyvault key sign --algorithm ES256.
  Only the SHA-256 digest of each document goes to a KMS; the private key never leaves it.
.EXAMPLE
  ./Sign-EnforcementPolicy.ps1 -BatchFile E:\enforcement-to-sign.json -KeyFile E:\list-signing-key.pem
.EXAMPLE
  ./Sign-EnforcementPolicy.ps1 -BatchFile .\enforcement-to-sign.json -AwsKmsKeyId alias/mashura-approved-list
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $BatchFile,
    [string] $KeyFile,
    [Security.SecureString] $Passphrase,
    [string] $AwsKmsKeyId,
    [string] $AzureKeyId,
    [string] $OutFile,
    # Skip the typed confirmation (automation and tests). The batch is still printed.
    [switch] $Yes
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
# Windows PowerShell 5.1 has neither ImportFromPem, [Convert]::ToHexString nor -Encoding utf8NoBOM, and PowerShell 7.0 runs on
# .NET Core 3.1, which has neither [Convert]::ToHexString nor [SHA256]::HashData (both arrive in .NET 5): a 7.0 Admin would fail at
# the line that builds keyId. So 7.1 or later is required. Signing happens on an Admin's computer, never on a cabinet, so the
# PowerShell on the cabinets is not affected.
if ($PSVersionTable.PSEdition -ne 'Core' -or $PSVersionTable.PSVersion -lt [version]'7.1') {
    throw "Run this script with PowerShell 7.1 or later (this is $($PSVersionTable.PSVersion)). Install it with 'winget install --id Microsoft.PowerShell', then run this again in pwsh."
}
if (@($AwsKmsKeyId, $AzureKeyId, $KeyFile | Where-Object { $_ }).Count -ne 1) { throw 'Name exactly one key: -KeyFile, -AwsKmsKeyId or -AzureKeyId.' }

# 1. The batch, checked to be a to-sign file before anyone is asked to sign it. A fleet-wide run is large, so the cap is generous.
$maxBytes = 64 * 1024 * 1024
$maxDocBytes = 16 * 1024    # one policy document, matching the agent's EnforcementPolicyTrust.MostBytes
$item = Get-Item -LiteralPath $BatchFile
if ($item.Length -gt $maxBytes) { throw "$BatchFile is larger than a to-sign batch can be ($maxBytes bytes)." }
try { $batch = [Text.UTF8Encoding]::new($false, $true).GetString([IO.File]::ReadAllBytes($item.FullName)) | ConvertFrom-Json } catch { throw "$BatchFile is not a to-sign file (it is not JSON)." }
if (-not $batch.PSObject.Properties['policies']) { throw "$BatchFile is not a to-sign file (it has no 'policies'). Download it from the console's enforcement signing page." }
$policies = @($batch.policies)
if ($policies.Count -eq 0) { Write-Host 'Nothing to sign: the batch is empty (no cabinet is waiting for a signature).'; return }

# 2. What is being signed, validated in full against the policy contract and shown so the Admin sees exactly what each signature
#    enforces before a single one is made. The server already stamped these bytes against the real JSON Schema, but the signing
#    computer is offline and holds no contracts folder, so the document's shape is re-checked here from the contract's own rules
#    (agent/.../enforcement-policy.schema.json): a required field, an unknown category, a bad mode, an out-of-shape desired value or
#    an over-long list stops the whole run. The display groups by the SHA-256 of the lines it renders, not by the revision string the
#    server wrote into the document: two documents can carry the same claimed revision yet different settings (the revision is stamped
#    by the server, and this offline tool must trust nothing it did not derive from the bytes itself), so grouping by the server's
#    string could hide the second one's settings under the first's rendering and sign it unseen. Keying on the rendered lines means
#    every distinct set of enforced settings is shown at least once, while cabinets whose settings are genuinely identical still
#    collapse to one rendering however many share them.
$categories = 'services.watched', 'services.disabled', 'firewall.policy', 'usb.suspendOff'
function Get-Sha256Hex([string] $text) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text))).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose() }
}
function ConvertTo-PolicyLines($doc, [string] $cabinetId) {
    foreach ($f in 'product', 'cabinetId', 'role', 'syncCabinet', 'revision', 'issuedAt', 'items', 'conflicts') {
        if (-not $doc.PSObject.Properties[$f]) { throw "Cabinet ${cabinetId}: the document has no '$f'." }
    }
    if ($doc.role -notin 'sync', 'satellite', 'standalone') { throw "Cabinet ${cabinetId}: role '$($doc.role)' is not sync, satellite or standalone." }
    if ($doc.syncCabinet -isnot [bool]) { throw "Cabinet ${cabinetId}: syncCabinet is not true or false." }
    $items = @($doc.items)
    if ($items.Count -gt 4) { throw "Cabinet ${cabinetId}: more than four enforced standards." }
    $byCat = @{}
    foreach ($it in $items) {
        foreach ($f in 'category', 'mode', 'desired') { if (-not $it.PSObject.Properties[$f]) { throw "Cabinet ${cabinetId}: an item has no '$f'." } }
        if ($it.category -notin $categories) { throw "Cabinet ${cabinetId}: '$($it.category)' is not an enforceable standard." }
        if ($byCat.ContainsKey($it.category)) { throw "Cabinet ${cabinetId}: '$($it.category)' appears twice." }
        if ($it.mode -notin 'hold', 'observe') { throw "Cabinet ${cabinetId}: '$($it.category)' has mode '$($it.mode)', not hold or observe." }
        $byCat[$it.category] = $it
    }
    $conf = @($doc.conflicts)
    if ($conf.Count -gt 16) { throw "Cabinet ${cabinetId}: more than sixteen conflicts." }
    foreach ($c in $conf) { if ($c -isnot [string] -or [string]::IsNullOrWhiteSpace($c)) { throw "Cabinet ${cabinetId}: a conflict name is not a service name." } }

    # Render, checking each desired value's shape as it is read, so the printed line and the validation never disagree.
    $lines = [Collections.Generic.List[string]]::new()
    $sync = if ($doc.syncCabinet) { '  (sync safeguard: no kept-disabled list is applied)' } else { '' }
    $lines.Add("Role: $($doc.role)$sync")
    $fw = $byCat['firewall.policy']
    if ($fw) {
        foreach ($p in 'domain', 'private', 'public') { if ($fw.desired.$p -isnot [bool]) { throw "Cabinet ${cabinetId}: the firewall '$p' switch is not true or false." } }
        $onOff = { param($b) if ($b) { 'on' } else { 'off' } }
        $lines.Add("Firewall: Domain $(& $onOff $fw.desired.domain), Private $(& $onOff $fw.desired.private), Public $(& $onOff $fw.desired.public)  [$($fw.mode)]")
    }
    $usb = $byCat['usb.suspendOff']
    if ($usb) {
        if ($usb.desired -isnot [bool]) { throw "Cabinet ${cabinetId}: USB selective suspend is not true or false." }
        $lines.Add("USB selective suspend: $(if ($usb.desired) { 'kept off' } else { 'allowed' })  [$($usb.mode)]")
    }
    # services.disabled is a broker put-back (its mode counts). services.watched is kept running by the service watcher, not the broker,
    # so its mode does not gate a put-back -- it is labelled as such rather than shown as hold/observe.
    $disabled = $byCat['services.disabled']
    if ($disabled) {
        $names = @($disabled.desired)
        if ($names.Count -gt 16) { throw "Cabinet ${cabinetId}: 'services.disabled' lists more than sixteen services." }
        foreach ($n in $names) { if ($n -isnot [string] -or [string]::IsNullOrWhiteSpace($n)) { throw "Cabinet ${cabinetId}: 'services.disabled' has a name that is not a service name." } }
        $lines.Add("Services kept disabled: $(if ($names.Count) { $names -join ', ' } else { 'none' })  [$($disabled.mode)]")
    }
    $watched = $byCat['services.watched']
    if ($watched) {
        $names = @($watched.desired)
        if ($names.Count -gt 16) { throw "Cabinet ${cabinetId}: 'services.watched' lists more than sixteen services." }
        foreach ($n in $names) { if ($n -isnot [string] -or [string]::IsNullOrWhiteSpace($n)) { throw "Cabinet ${cabinetId}: 'services.watched' has a name that is not a service name." } }
        $lines.Add("Services kept running: $(if ($names.Count) { $names -join ', ' } else { 'none' })  (service watcher, never broker put-back)")
    }
    $lines.Add("Conflicts (never enforced either way): $(if ($conf.Count) { $conf -join ', ' } else { 'none' })")
    return $lines
}

$bySettings = [ordered]@{}
foreach ($p in $policies) {
    foreach ($f in 'cabinetId', 'revision', 'document') { if (-not $p.PSObject.Properties[$f]) { throw "$BatchFile has a policy with no $f." } }
    $docBytes = try { [Convert]::FromBase64String($p.document) } catch { throw "Cabinet $($p.cabinetId): its document is not base64." }
    if ($docBytes.Length -eq 0 -or $docBytes.Length -gt $maxDocBytes) { throw "Cabinet $($p.cabinetId): its document is empty or larger than $maxDocBytes bytes." }
    $doc = try { [Text.UTF8Encoding]::new($false, $true).GetString($docBytes) | ConvertFrom-Json } catch { throw "Cabinet $($p.cabinetId): its document is not JSON." }
    if ($doc.product -ne 'mashura-enforcement-policy') { throw "Cabinet $($p.cabinetId): its document is not an enforcement policy (product '$($doc.product)')." }
    if ("$($doc.cabinetId)" -ne "$($p.cabinetId)") { throw "Cabinet $($p.cabinetId): its document is for another cabinet ($($doc.cabinetId))." }
    if ("$($doc.revision)" -ne "$($p.revision)") { throw "Cabinet $($p.cabinetId): its document's revision does not match the batch." }
    $lines = ConvertTo-PolicyLines $doc "$($p.cabinetId)"
    # Key on the rendered settings, never on the server's revision string: a document whose settings differ is a distinct group and is
    # shown, even if it claims a revision another document already carried.
    $key = Get-Sha256Hex ($lines -join "`n")
    if (-not $bySettings.Contains($key)) { $bySettings[$key] = [ordered]@{ count = 0; example = "$($p.cabinetId)"; lines = $lines; revisions = [Collections.Generic.SortedSet[string]]::new() } }
    $bySettings[$key].count++
    [void] $bySettings[$key].revisions.Add("$($p.revision)")
}
$groups = @($bySettings.Keys)
Write-Host ''
Write-Host "Enforcement policies to sign: $($policies.Count) cabinet$(if ($policies.Count -ne 1) { 's' }), $($groups.Count) distinct set$(if ($groups.Count -ne 1) { 's' }) of enforced settings."
$shown = 0
foreach ($key in $groups) {
    if ($shown -ge 25) { Write-Host ''; Write-Host "  ... and $($groups.Count - 25) more distinct settings (all validated)."; break }
    $g = $bySettings[$key]
    $revs = @($g.revisions)
    $revLabel = if ($revs.Count -eq 1) { $revs[0].Substring(0, [Math]::Min(16, $revs[0].Length)) } else { "$($revs.Count) stamped revisions" }
    Write-Host ''
    Write-Host ("  settings {0}  (revision {1})  --  {2} cabinet{3} (e.g. {4})" -f $key.Substring(0, 16), $revLabel, $g.count, $(if ($g.count -ne 1) { 's' }), $g.example)
    foreach ($l in $g.lines) { Write-Host "      $l" }
    $shown++
}
Write-Host ''
if (-not $Yes) {
    $answer = Read-Host "Type SIGN to sign all $($policies.Count) policies with the list-signing key"
    if ($answer -cne 'SIGN') { throw 'Not signed: the batch was not confirmed.' }
}

# 3. The key, loaded once, and a signer closure over the digest only.
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $tmp | Out-Null
function ConvertTo-Der([byte[]] $raw) {
    # IEEE P1363 r||s (Azure) to the DER SEQUENCE the agent verifies.
    if ($raw.Length -ne 64) { throw 'Expected a 64-byte ES256 signature.' }
    function Trim([byte[]] $b) { $i = 0; while ($i -lt $b.Length - 1 -and $b[$i] -eq 0) { $i++ }; return [byte[]]$b[$i..($b.Length - 1)] }
    $w = [Formats.Asn1.AsnWriter]::new([Formats.Asn1.AsnEncodingRules]::DER)
    $seq = $w.PushSequence()
    $w.WriteIntegerUnsigned([byte[]](Trim $raw[0..31])); $w.WriteIntegerUnsigned([byte[]](Trim $raw[32..63]))
    $seq.Dispose()
    return $w.Encode()
}
try {
    if ($KeyFile) {
        $pem = Get-Content -Raw -LiteralPath $KeyFile
        $key = [Security.Cryptography.ECDsa]::Create()
        if ($pem -match 'ENCRYPTED PRIVATE KEY') {
            if (-not $Passphrase) { $Passphrase = Read-Host -AsSecureString 'Passphrase for the list-signing key' }
            $key.ImportFromEncryptedPem($pem, [Net.NetworkCredential]::new('', $Passphrase).Password)
        } elseif ($pem -match 'PRIVATE KEY') { $key.ImportFromPem($pem) } else { throw "$KeyFile does not hold a private key." }
        if ($key.KeySize -ne 256) { throw "$KeyFile is not a P-256 key." }
        $spki = $key.ExportSubjectPublicKeyInfo()
        $Sign = { param([byte[]] $digest) $key.SignHash($digest, [Security.Cryptography.DSASignatureFormat]::Rfc3279DerSequence) }
    } elseif ($AwsKmsKeyId) {
        $aws = (Get-Command aws -CommandType Application).Source
        $pub = & $aws @('kms', 'get-public-key', '--key-id', $AwsKmsKeyId, '--query', 'PublicKey', '--output', 'text')
        if ($LASTEXITCODE -ne 0) { throw 'aws kms get-public-key failed.' }
        $spki = [Convert]::FromBase64String($pub.Trim())
        $Sign = {
            param([byte[]] $digest)
            $f = Join-Path $tmp 'digest'; [IO.File]::WriteAllBytes($f, $digest)
            $b64 = & $aws @('kms', 'sign', '--key-id', $AwsKmsKeyId, '--message', "fileb://$f", '--message-type', 'DIGEST', '--signing-algorithm', 'ECDSA_SHA_256', '--query', 'Signature', '--output', 'text')
            if ($LASTEXITCODE -ne 0) { throw 'aws kms sign failed.' }
            return [Convert]::FromBase64String($b64.Trim())
        }
    } else {
        $az = (Get-Command az -CommandType Application).Source
        & $az @('keyvault', 'key', 'download', '--id', $AzureKeyId, '--encoding', 'DER', '--file', (Join-Path $tmp 'public.der')) | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'az keyvault key download failed.' }
        $spki = [IO.File]::ReadAllBytes((Join-Path $tmp 'public.der'))
        $Sign = {
            param([byte[]] $digest)
            $out = & $az @('keyvault', 'key', 'sign', '--id', $AzureKeyId, '--algorithm', 'ES256', '--digest', [Convert]::ToBase64String($digest), '--output', 'json') | ConvertFrom-Json
            if ($LASTEXITCODE -ne 0) { throw 'az keyvault key sign failed.' }
            $value = if ($out.PSObject.Properties['signature']) { $out.signature } else { $out.result }
            $value = $value.Replace('-', '+').Replace('_', '/'); while ($value.Length % 4) { $value += '=' }
            return ConvertTo-Der ([Convert]::FromBase64String($value))
        }
    }

    # 4. Sign each document over its digest, checked here with the public half exactly as the server and cabinet will.
    $verifier = [Security.Cryptography.ECDsa]::Create(); $verifier.ImportSubjectPublicKeyInfo($spki, [ref]0)
    $keyId = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($spki)).ToLowerInvariant()
    $signatures = foreach ($p in $policies) {
        $docBytes = [Convert]::FromBase64String($p.document)
        $digest = [Security.Cryptography.SHA256]::HashData($docBytes)
        $der = & $Sign $digest
        if (-not $verifier.VerifyHash($digest, $der, [Security.Cryptography.DSASignatureFormat]::Rfc3279DerSequence)) { throw "Cabinet $($p.cabinetId): the signature does not verify against the key's public half." }
        [ordered]@{ cabinetId = "$($p.cabinetId)"; revision = "$($p.revision)"; signature = [ordered]@{ keyId = $keyId; algorithm = 'ecdsa-p256-sha256'; signature = [Convert]::ToBase64String($der) } }
    }
    if ($KeyFile) { $key.Dispose() }
} finally { Remove-Item -Recurse -Force $tmp }

# 5. Written as a signatures file to upload on the same console page.
if (-not $OutFile) { $OutFile = [IO.Path]::ChangeExtension($item.FullName, $null).TrimEnd('.') + '.signatures.json' }
Set-Content -LiteralPath $OutFile -Value (@{ signatures = @($signatures) } | ConvertTo-Json -Depth 6 -Compress) -NoNewline -Encoding utf8NoBOM
Write-Host "Signed $($policies.Count) policies with key $($keyId.Substring(0, 16)). Upload $OutFile on the enforcement signing page."
