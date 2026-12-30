param([int]$Phase,[string]$RunId)
$ErrorActionPreference='Stop'
if ($RunId -notmatch '^[a-zA-Z0-9-]+$' -or $Phase -lt 1 -or $Phase -gt 5) { throw 'Invalid run identifier or phase' }
$taskRoot='C:\Users\joshl\Desktop\ragdolls-lol-unity'
$snapshot=Join-Path $taskRoot ('Tools\HUMAN-002D\Snapshots\'+$RunId)
$output=Join-Path $taskRoot ('Tools\HUMAN-002D\Runs\'+$RunId)
if (Test-Path -LiteralPath $output) { throw 'Existing evidence would be overwritten; choose a unique run identifier' }
New-Item -ItemType Directory -Force -Path $snapshot | Out-Null
Copy-Item -LiteralPath (Join-Path $taskRoot 'Assets\HUMAN-002D\Human002DBalance.cs'),(Join-Path $taskRoot 'Assets\HUMAN-002D\Human002DPhases.cs'),(Join-Path $taskRoot 'Assets\HUMAN-002D\Editor\Human002DExecute.cs') -Destination $snapshot
$unityArguments=@('-batchmode','-nographics','-projectPath',$taskRoot,'-executeMethod','Human002DExecute.Run','-h2dPhase',[string]$Phase,'-h2dRun',$RunId,'-logFile',('Tools/HUMAN-002D/'+$RunId+'.log'))
$taskProcess=Start-Process -FilePath 'C:\Program Files\Unity\Hub\Editor\6000.7.1f1\Editor\Unity.exe' -ArgumentList $unityArguments -PassThru -Wait -WindowStyle Hidden
if($taskProcess.ExitCode -ne 0) { throw ('Unity exited '+$taskProcess.ExitCode) }
Write-Output ($RunId+' complete')
