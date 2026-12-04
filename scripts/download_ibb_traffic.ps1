param(
    [string]$StartMonth = "202406",
    [string]$EndMonth = "202411",
    [string]$OutDir = "data\raw"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Write-Host "Fetching resource list from IBB Open Data API..."
$resp = Invoke-RestMethod -Uri "https://data.ibb.gov.tr/api/3/action/package_show?id=hourly-traffic-density-data-set" -UseBasicParsing

$targets = $resp.result.resources | Where-Object {
    $fn = [System.IO.Path]::GetFileName($_.url)
    if ($fn -match "^traffic_density_(\d{6})\.csv$") {
        $ym = $Matches[1]
        return ($ym -ge $StartMonth -and $ym -le $EndMonth)
    }
    return $false
} | Sort-Object { [System.IO.Path]::GetFileName($_.url) }

Write-Host "Found $($targets.Count) monthly CSV files ($StartMonth - $EndMonth)."

foreach ($res in $targets) {
    $origFn = [System.IO.Path]::GetFileName($res.url)
    $fn = $origFn -replace "^traffic_density_(\d{4})(\d{2})\.csv$", '$1-$2_ibb_trafik.csv'
    $dest = Join-Path $OutDir $fn
    $expectedSize = [long]$res.size

    if ((Test-Path $dest) -and ((Get-Item $dest).Length -eq $expectedSize)) {
        Write-Host "[SKIP] $fn already exists ($([math]::Round($expectedSize/1MB, 1)) MB)"
        continue
    }

    Write-Host "[DOWN] $fn ($([math]::Round($expectedSize/1MB, 1)) MB)..."
    & curl.exe -fL --retry 3 --retry-delay 2 -sS -o $dest $res.url
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to download $fn (curl exit code $LASTEXITCODE)"
    }
    $actualSize = (Get-Item $dest).Length
    Write-Host "[DONE] $fn -> $([math]::Round($actualSize/1MB, 1)) MB"
}

Write-Host "`nAll downloads completed. Summary:"
Get-ChildItem $OutDir -Filter "*_ibb_trafik.csv" | Sort-Object Name |
    Select-Object Name, @{N='MB';E={[math]::Round($_.Length/1MB, 1)}} | Format-Table -AutoSize
