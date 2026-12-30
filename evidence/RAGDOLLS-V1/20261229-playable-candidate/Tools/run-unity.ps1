param([string]$RunId,[ValidateSet('Regression','Web','Both')][string]$Mode='Both')
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location -LiteralPath $root
$run=Join-Path $PSScriptRoot "Runs/$RunId"
if($RunId -notmatch '^[a-zA-Z0-9-]+$' -or (Test-Path -LiteralPath $run)){throw 'Choose a fresh alphanumeric run ID'}
New-Item -ItemType Directory -Path $run | Out-Null
$unity='C:/Program Files/Unity/Hub/Editor/6000.7.1f1/Editor/Unity.exe'
function Invoke-V1Unity([string]$tag,[string[]]$arguments){
    $log=Join-Path $run "$tag.log"
    $params=@('-batchmode','-nographics','-projectPath',('"' + $root + '"'),'-logFile',('"' + $log + '"'))+$arguments
    $process=Start-Process -FilePath $unity -ArgumentList $params -PassThru -Wait -WindowStyle Hidden
    Select-String -Path $log -Pattern 'error CS|Exception|V1 WEB' | Select-Object -First 10
    if($process.ExitCode -ne 0){throw "Unity $tag exited $($process.ExitCode)"}
}
if($Mode -ne 'Web'){
    foreach($modeName in @('on','off')){
        $env:V1_RESULT=Join-Path $run "$modeName.json"
        $arguments=@('-executeMethod','V1Build.Regression')
        if($modeName -eq 'off'){$arguments+='-v1Off'}
        Invoke-V1Unity $modeName $arguments
        if(!(Test-Path -LiteralPath $env:V1_RESULT)){throw "Missing regression evidence for $modeName"}
    }
}
if($Mode -ne 'Regression'){
    Invoke-V1Unity 'build' @('-buildTarget','WebGL','-executeMethod','V1Build.Web','-quit')
}
