param(
    [Parameter(Mandatory=$true)][string]$Unity,
    [Parameter(Mandatory=$true)][string]$Log,
    [ValidateSet('Web','CompareSolvers','AuditContacts')][string]$Experiment='Web'
)
$ErrorActionPreference='Stop'
$project=(Get-Location).Path
$settings=@{}
foreach($file in @('ProjectSettings/DynamicsManager.asset','ProjectSettings/ProjectSettings.asset')) {
    $location=Join-Path $project $file
    $settings[$location]=[System.IO.File]::ReadAllBytes($location)
}
try {
    $arguments=@('-batchmode','-nographics','-projectPath',('"'+$project+'"'),
        '-logFile',('"'+$Log+'"'),'-executeMethod',("PassiveStabilityBuild."+$Experiment),'-quit')
    $editor=Start-Process -FilePath $Unity -ArgumentList $arguments -PassThru -Wait -WindowStyle Hidden
    if($editor.ExitCode -ne 0) { throw "Unity exited with status $($editor.ExitCode). Check $Log." }
} finally {
    # The Editor may reserialize a touched asset while quitting. Restore the
    # original project bytes after the Editor process has exited.
    foreach($location in $settings.Keys) { [System.IO.File]::WriteAllBytes($location,$settings[$location]) }
}
