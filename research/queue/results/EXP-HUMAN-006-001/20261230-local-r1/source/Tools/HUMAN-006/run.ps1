param(
    [Parameter(Mandatory=$true)][string]$Name,
    [ValidateSet('EditorBatch','Web')][string]$Action='EditorBatch',
    [ValidateSet('Passive','Actuation','Contact','Stance','Quiet10','Quiet30','Quiet60','Weight','WeightSlow','WeightWrench','WeightPose','WeightExact','WeightShare','WeightServo','Transition')][string]$Stage='Passive',
    [switch]$NegativeTgs,
    [switch]$Interactive,
    [string]$BuildDir='Builds/HUMAN006Passive'
)
$ErrorActionPreference='Stop'
$unity='C:/Program Files/Unity/Hub/Editor/6000.7.1f1/Editor/Unity.exe'
$root=(Get-Location).Path
$run=Join-Path $root ('Tools/HUMAN-006/Runs/'+$Name)
if(Test-Path -LiteralPath $run){throw "Run already exists: $run"}
New-Item -Path $run -ItemType Directory | Out-Null
if($Stage -ne 'Passive'){
    $snapshot=Join-Path $run 'Source'
    New-Item -Path $snapshot -ItemType Directory | Out-Null
    Get-ChildItem -LiteralPath (Join-Path $root 'Assets/HUMAN-006/Scripts') -File -Filter '*.cs' |
        ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $snapshot }
}
$log=Join-Path $run 'unity.log'
$physics=Join-Path $root 'ProjectSettings/DynamicsManager.asset'
$player=Join-Path $root 'ProjectSettings/ProjectSettings.asset'
$priorPhysics=[IO.File]::ReadAllBytes($physics)
$priorPlayer=[IO.File]::ReadAllBytes($player)
try {
    $env:H6_RUN_DIR=$run
    $env:H6_BUILD_DIR=$BuildDir
    $env:H6_STAGE=$Stage
    $env:H6_INTERACTIVE=if($Interactive){'1'}else{'0'}
    $env:H6_EDITOR_TEST=if($Action -eq 'EditorBatch'){'1'}else{'0'}
    $env:H6_EXPECT_TGS=if($NegativeTgs){'1'}else{'0'}
    $solver=if($NegativeTgs){'1'}else{'0'}
    $yaml=[Text.Encoding]::UTF8.GetString($priorPhysics)
    if(([regex]::Matches($yaml,'(?m)^  m_SolverType: [01]\b')).Count -ne 1){throw 'Missing unique PhysicsManager solver field'}
    $yaml=[regex]::Replace($yaml,'(?m)^  m_SolverType: [01]\b',"  m_SolverType: $solver")
    [IO.File]::WriteAllText($physics,$yaml,[Text.UTF8Encoding]::new($false))
    [IO.File]::Copy($physics,(Join-Path $run 'PhysicsManager-at-launch.asset'))
    $cli=@('-batchmode','-nographics','-projectPath',('"'+$root+'"'),'-logFile',('"'+$log+'"'),'-executeMethod',('Human006Build.'+$Action))
    if($Action -eq 'Web'){$cli+= '-quit'}
    $process=Start-Process -FilePath $unity -ArgumentList $cli -PassThru -Wait -WindowStyle Hidden
    Select-String -LiteralPath $log -Pattern 'error CS|HUMAN-006 WEB|H6-001|HUMAN-006 physics blocked' | Select-Object -Last 15 | ForEach-Object Line
    if($process.ExitCode -ne 0){throw "Unity exited with status $($process.ExitCode). See $log"}
} finally {
    [IO.File]::WriteAllBytes($physics,$priorPhysics)
    [IO.File]::WriteAllBytes($player,$priorPlayer)
}
