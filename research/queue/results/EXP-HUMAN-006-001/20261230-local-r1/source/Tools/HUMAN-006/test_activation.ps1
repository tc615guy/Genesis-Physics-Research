$ErrorActionPreference='Stop'
$dir='Tools/HUMAN-006/Runs/activation-csharp-r1'
New-Item -Path $dir -ItemType Directory -Force | Out-Null
Add-Type -Path 'Assets/HUMAN-006/Scripts/ActivationDynamics.cs'
$step=[single](1/120)
$a=[single]0
$rise=0
$fall=0
$bounded=$true
for($tick=1;$tick -le 240;$tick++){
    $a=[Human006.ActivationDynamics]::Advance($a,1,$step)
    $bounded=$bounded-and $a -ge 0 -and $a -le 1
    if($rise -eq 0 -and $a -ge .90){$rise=$tick}
}
for($tick=1;$tick -le 240;$tick++){
    $a=[Human006.ActivationDynamics]::Advance($a,0,$step)
    $bounded=$bounded-and $a -ge 0 -and $a -le 1
    if($fall -eq 0 -and $a -le .10){$fall=$tick}
}
$passed=$bounded -and $rise -eq 3 -and $fall -eq 11 -and $fall/$rise -gt 3
$json=@{milestone='H6-002';runtime='Production C# model via Add-Type';passed=$passed;bounded=$bounded;
    riseTicks=$rise;fallTicks=$fall;riseSeconds=($rise*$step);fallSeconds=($fall*$step);asymmetry=($fall/$rise)} | ConvertTo-Json
[IO.File]::WriteAllText((Join-Path (Get-Location) "$dir/result.json"),$json)
Write-Output $json
if(!$passed){throw 'H6-002 C# activation gate failed'}
