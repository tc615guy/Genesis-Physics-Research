param([ValidateSet('Run','Build')]$Mode='Run',[Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9-]+$')]$Id)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$evidence=Join-Path $PSScriptRoot "Runs\$Id"
if(Test-Path -LiteralPath $evidence){throw 'Choose a new evidence ID'}
New-Item -ItemType Directory -Path $evidence | Out-Null
$env:H3_LAB_EVIDENCE=$evidence
$exe="C:\Program Files\Unity\Hub\Editor\6000.7.1f1\Editor\Unity.exe"
$arguments=@('-batchmode','-nographics','-projectPath',('"' + $root + '"'),'-executeMethod',"Human003Execute.$Mode",'-logFile',('"' + $evidence + '\unity.log"'))
if($Mode -eq 'Build'){$arguments+=@('-quit','-buildTarget','WebGL')}
$p=Start-Process -FilePath $exe -ArgumentList $arguments -Wait -PassThru -WindowStyle Hidden
if($p.ExitCode -ne 0){throw "Unity exit $($p.ExitCode)"}
Get-Content (Join-Path $evidence unity.log) | Select-String 'H3 LAB|H3 BUILD|error CS|Exception'
if($Mode -eq 'Run' -and !(Test-Path -LiteralPath (Join-Path $evidence 'firm.csv'))){throw 'No evidence'}
