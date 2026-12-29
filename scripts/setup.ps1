$file = Join-Path $PSScriptRoot '../.env'
$example = Join-Path $PSScriptRoot '../.env.example'
if (!(Test-Path -LiteralPath $file)) {
    Copy-Item -LiteralPath $example -Destination $file
}

$settings = [System.Collections.Generic.List[string]]::new()
$settings.AddRange([string[]](Get-Content -LiteralPath $file))
$modified = $false
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try {
    foreach ($key in 'POSTGRES_PASSWORD', 'AI_PASSWORD', 'JWT_SECRET') {
        $index = $settings.FindLastIndex([Predicate[string]]{ param($line) $line -match "^$key=" })
        if ($index -ge 0 -and $settings[$index].Substring($key.Length + 1).Trim()) {
            continue
        }

        $bytes = New-Object byte[] 32
        $rng.GetBytes($bytes)
        $entry = $key + '=' + [BitConverter]::ToString($bytes).Replace('-', '')
        if ($index -ge 0) {
            $settings[$index] = $entry
        } else {
            $settings.Add($entry)
        }
        $modified = $true
    }
} finally {
    $rng.Dispose()
}
if ($modified) {
    [IO.File]::WriteAllLines($file, $settings, [System.Text.UTF8Encoding]::new($false))
}
