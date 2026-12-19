$ErrorActionPreference = 'Stop'
$repository = Split-Path -Parent $PSScriptRoot
$plugin = Join-Path $PSScriptRoot 'american-military-record'
$manifest = Get-Content -LiteralPath (Join-Path $plugin 'plugin.json') -Raw | ConvertFrom-Json -AsHashtable
$intake = $manifest.extensions['com.openai']
if (-not $intake.review.demo_recording_url) {
    throw 'Set the verified walkthrough URL in plugin.json before creating the public submission ZIP.'
}
if ($intake.review.test_cases.positive.Count -ne 5 -or $intake.review.test_cases.negative.Count -ne 3) {
    throw 'The submission must include five positive and three negative review cases.'
}

$mcp = Get-Content -LiteralPath (Join-Path $plugin 'mcp.json') -Raw | ConvertFrom-Json -AsHashtable
$mcp.mcpServers['american-military-record']['extensions'] = @{
    'com.openai' = @{ auth = @{ type = 'none' } }
}
$config = $mcp | ConvertTo-Json -Depth 12
$files = @('plugin.json', 'assets/icon.png', 'skills/american-military-record/SKILL.md')
foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath (Join-Path $plugin $file) -PathType Leaf)) {
        throw "Missing package file $file"
    }
}
$logo = Get-Item -LiteralPath (Join-Path $plugin 'assets/icon.png')
Add-Type -AssemblyName System.Drawing
$bitmap = [System.Drawing.Image]::FromFile($logo.FullName)
try {
    if ($bitmap.Width -ne $bitmap.Height -or $bitmap.Width -lt 48 -or
        $bitmap.Width -gt 1024 -or $logo.Length -gt 1MB) {
        throw 'The OpenAI upload portal requires a square icon of 48 to 1024 pixels and at most 1 MiB.'
    }
} finally {
    $bitmap.Dispose()
}
$artifactDir = Join-Path $repository '.build/submissions'
New-Item -Path $artifactDir -ItemType Directory -Force | Out-Null
$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$output = Join-Path $artifactDir "american-military-record-$($manifest.version)-$stamp.zip"
$stream = [System.IO.File]::Open($output,[System.IO.FileMode]::CreateNew)
try {
    $zip = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($file in $files) {
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $zip, (Join-Path $plugin $file), $file, [System.IO.Compression.CompressionLevel]::Optimal
            ) | Out-Null
        }
        $mcpEntry = $zip.CreateEntry('mcp.json')
        $writer = [System.IO.StreamWriter]::new($mcpEntry.Open(), [System.Text.UTF8Encoding]::new($false))
        try { $writer.WriteLine($config) } finally { $writer.Dispose() }
    } finally {
        $zip.Dispose()
    }
} finally {
    $stream.Dispose()
}
Write-Output $output
