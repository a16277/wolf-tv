# Wolf TV for Windows 11: sets this PC up as the TV's console, in one go.
# Started by INSTALAR.cmd (as administrator). Safe to run again: it only redoes what's needed.
#
#  1. Copies Wolf TV to C:\WolfTV and builds its system helper (with Windows' own C# compiler).
#  2. Installs Steam, Discord, Roblox, the Epic Games Launcher (Fortnite), PCSX2 and Dolphin.
#  3. Cleans Windows: removes the apps a TV doesn't need, Copilot, ads, tips and pop-ups.
#  4. TV settings: no sleep or hibernation (Wolf TV does standby itself), no lock screen,
#     Game Bar off (it would open with the PS button), Windows Update never restarts while in use.
#  5. Signs in by itself and opens Wolf TV instead of the Windows desktop.

param([switch]$NoApps, [switch]$NoClean, [switch]$NoShell, [switch]$Update)
# -Update (ATUALIZAR.cmd): only the new Wolf TV, nothing else is redone.
if ($Update) { $NoApps = $true; $NoClean = $true; $NoShell = $true }

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = 'C:\WolfTV'
$App = Join-Path $Root 'app'
$Exe = Join-Path $App 'PS5 Game Launcher.exe'
New-Item -ItemType Directory -Force -Path $Root | Out-Null
Start-Transcript -Path (Join-Path $Root 'setup-log.txt') -Append | Out-Null

function Step($n, $text) { Write-Host ''; Write-Host "[$n/5] $text" -ForegroundColor Cyan }
function Ok($text) { Write-Host "   OK  $text" -ForegroundColor Green }
function Warn($text) { Write-Host "   !   $text" -ForegroundColor Yellow }
function RegSet($path, $name, $value, $type = 'DWord') {
  if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
  New-ItemProperty -Path $path -Name $name -Value $value -PropertyType $type -Force | Out-Null
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Write-Host 'Abre o INSTALAR.cmd (ele pede para ser administrador).' -ForegroundColor Red; Read-Host 'Enter para sair'; exit 1 }

Write-Host ''
Write-Host '  W O L F   T V   -   instalacao para Windows' -ForegroundColor White
Write-Host '  Demora uns 10 a 30 minutos (depende da internet). Nao desligues o PC.' -ForegroundColor Gray

# ------------------------------------------------------------------ 1. Wolf TV
Step 1 'Wolf TV'
Get-Process -Name 'PS5 Game Launcher' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Get-Process -Name 'WolfShell' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1
if (-not (Test-Path (Join-Path $Here 'app\PS5 Game Launcher.exe'))) { Write-Host "Falta a pasta 'app' ao lado deste ficheiro." -ForegroundColor Red; Read-Host 'Enter para sair'; exit 1 }
robocopy (Join-Path $Here 'app') $App /MIR /NFL /NDL /NJH /NJS /NP /R:2 /W:2 | Out-Null
Copy-Item (Join-Path $Here 'Back to Wolf TV.cmd') $Root -Force
Copy-Item (Join-Path $Here 'Back to Wolf TV.cmd') ([Environment]::GetFolderPath('Desktop')) -Force -ErrorAction SilentlyContinue
# Wolf TV updates itself from Settings (without administrator): this user may change C:\WolfTV.
icacls $Root /grant "*S-1-5-32-545:(OI)(CI)M" /T /C /Q | Out-Null
# Downloaded files carry a "from the internet" mark that makes Windows ask before opening them.
Get-ChildItem $Root -Recurse -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue
Ok "copiada para $App"

# The system helper (volume, Bluetooth, the PS button, DualSense...) and the shell, built here.
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$native = Join-Path $App 'resources\app.asar.unpacked\main\native'
if ((Test-Path $csc) -and (Test-Path $native)) {
  Copy-Item (Join-Path $Here 'native\syshelper.cs') $native -Force
  Copy-Item (Join-Path $Here 'native\build.cmd') $native -Force
  Push-Location $native
  cmd /c build.cmd | Out-Host
  Pop-Location
  Remove-Item (Join-Path $native 'syshelper.cs'), (Join-Path $native 'build.cmd') -Force -ErrorAction SilentlyContinue
  if (Test-Path (Join-Path $native 'syshelper.exe')) { Ok 'ajudante do sistema (volume, Bluetooth, botao PS)' } else { Warn 'o ajudante do sistema nao compilou: a Wolf TV abre na mesma, sem volume/Bluetooth' }
  & $csc /nologo /optimize+ /target:winexe /platform:x64 /out:"$Root\WolfShell.exe" (Join-Path $Here 'WolfShell.cs') | Out-Host
  if (Test-Path "$Root\WolfShell.exe") { Ok 'modo consola (WolfShell)' } else { Warn 'WolfShell nao compilou' }
} else { Warn 'nao encontrei o compilador C# do Windows (.NET Framework 4)' }

# Shortcuts: Start menu (for the desktop mode) and the firewall rule for the phone remote / Connect AI.
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut("$env:ProgramData\Microsoft\Windows\Start Menu\Programs\Wolf TV.lnk")
$lnk.TargetPath = $Exe; $lnk.WorkingDirectory = $App; $lnk.Save()
Remove-NetFirewallRule -DisplayName 'Wolf TV' -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName 'Wolf TV' -Direction Inbound -Program $Exe -Action Allow -Profile Private,Domain | Out-Null
# The home network as "Private" (so the phone can reach the TV).
Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' } | ForEach-Object { Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private -ErrorAction SilentlyContinue }
foreach ($d in 'Games\Wii', 'Games\GameCube', 'Games\PS2', 'Pictures\Wolf TV Avatars', 'Pictures\Wolf TV') { New-Item -ItemType Directory -Force -Path (Join-Path $env:USERPROFILE $d) | Out-Null }
Ok 'pastas de jogos em Games\Wii, Games\GameCube e Games\PS2'

# ------------------------------------------------------------------- 2. apps
Step 2 'Apps e jogos'
$winget = Get-Command winget -ErrorAction SilentlyContinue
if (-not $winget) {
  try { Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft.DesktopAppInstaller_8wekyb3d8bbwe -ErrorAction Stop; $winget = Get-Command winget -ErrorAction SilentlyContinue } catch {}
}
if ($NoApps) { Warn 'saltado (-NoApps)' }
elseif (-not $winget) { Warn 'o winget nao existe ainda: abre a Microsoft Store, atualiza o "App Installer" e corre o INSTALAR.cmd outra vez' }
else {
  winget source update --disable-interactivity | Out-Null
  $apps = [ordered]@{
    'Valve.Steam' = 'Steam'; 'Discord.Discord' = 'Discord'; 'Roblox.Roblox' = 'Roblox';
    'EpicGames.EpicGamesLauncher' = 'Epic Games (Fortnite)'; 'PCSX2Team.PCSX2' = 'PCSX2 (PS2)'; '7zip.7zip' = '7-Zip'
  }
  foreach ($id in $apps.Keys) {
    winget list --id $id -e --accept-source-agreements --disable-interactivity 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { Ok "$($apps[$id]) (ja estava)"; continue }
    Write-Host "   ... $($apps[$id])"
    winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements --disable-interactivity --source winget | Out-Null
    if ($LASTEXITCODE -eq 0) { Ok $apps[$id] } else { Warn "$($apps[$id]) nao instalou (codigo $LASTEXITCODE): podes instalar depois na Wolf Store" }
  }

  # Dolphin (Wii / GameCube): winget only has a very old one, so the newest from dolphin-emu.org,
  # in portable mode (its settings next to it, where Wolf TV sets it up).
  $dolphin = Join-Path $env:LOCALAPPDATA 'WolfTV\Dolphin'
  if (-not (Test-Path (Join-Path $dolphin 'Dolphin.exe'))) {
    try {
      $page = (Invoke-WebRequest -UseBasicParsing 'https://dolphin-emu.org/download/').Content
      $url = [regex]::Match($page, 'https://dl\.dolphin-emu\.org/releases/[^"''\s]+?-x64\.7z').Value
      if (-not $url) { throw 'no link' }
      $tmp = Join-Path $env:TEMP 'dolphin.7z'
      Invoke-WebRequest -UseBasicParsing $url -OutFile $tmp
      $7z = @("$env:ProgramFiles\7-Zip\7z.exe", "${env:ProgramFiles(x86)}\7-Zip\7z.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
      $out = Join-Path $env:TEMP 'dolphin-x'
      Remove-Item $out -Recurse -Force -ErrorAction SilentlyContinue
      if ($7z) { & $7z x $tmp "-o$out" -y | Out-Null } else { tar -xf $tmp -C (New-Item -ItemType Directory -Force $out).FullName }
      $exe = Get-ChildItem $out -Recurse -Filter 'Dolphin.exe' | Select-Object -First 1
      if (-not $exe) { throw 'not unpacked' }
      New-Item -ItemType Directory -Force -Path $dolphin | Out-Null
      robocopy $exe.DirectoryName $dolphin /E /NFL /NDL /NJH /NJS /NP | Out-Null
      Set-Content -Path (Join-Path $dolphin 'portable.txt') -Value ''
      Ok "Dolphin (Wii / GameCube): $(Split-Path $url -Leaf)"
    } catch { Warn "Dolphin nao instalou ($($_.Exception.Message)): os jogos de Wii ficam para depois" }
  } else { Ok 'Dolphin (ja estava)' }
}

# ----------------------------------------------------------------- 3. clean
Step 3 'Limpar o Windows'
if ($NoClean) { Warn 'saltado (-NoClean)' } else {
  # Apps a TV doesn't need. (Kept: Store, Edge, Xbox / Gaming Services, Photos, Calculator, Settings.)
  $remove = @(
    'Microsoft.BingNews', 'Microsoft.BingWeather', 'Microsoft.BingSearch', 'Microsoft.GetHelp', 'Microsoft.Getstarted',
    'Microsoft.MicrosoftOfficeHub', 'Microsoft.MicrosoftSolitaireCollection', 'Microsoft.People', 'Microsoft.PowerAutomateDesktop',
    'Microsoft.Todos', 'Microsoft.WindowsFeedbackHub', 'Microsoft.WindowsMaps', 'Microsoft.YourPhone', 'Microsoft.ZuneVideo',
    'MicrosoftTeams', 'MSTeams', 'Microsoft.Copilot', 'Microsoft.Windows.Ai.Copilot.Provider', 'Microsoft.OutlookForWindows',
    'microsoft.windowscommunicationsapps', 'MicrosoftCorporationII.MicrosoftFamily', 'MicrosoftCorporationII.QuickAssist',
    'Microsoft.Windows.DevHome', 'Microsoft.549981C3F5F10', 'Clipchamp.Clipchamp', 'Microsoft.MicrosoftStickyNotes',
    'Microsoft.WindowsAlarms', 'Microsoft.WindowsSoundRecorder', 'Microsoft.Office.OneNote', 'Microsoft.SkypeApp',
    'Microsoft.MixedReality.Portal', 'Microsoft.Microsoft3DViewer', 'Microsoft.Wallet', 'Microsoft.Messaging',
    '7EE7776C.LinkedInforWindows', 'SpotifyAB.SpotifyMusic', 'Disney.37853FC22B2CE', 'Facebook.Facebook', 'Facebook.Instagram',
    'BytedancePte.Ltd.TikTok', 'AmazonVideo.PrimeVideo', 'king.com.CandyCrushSaga', 'king.com.CandyCrushSodaSaga'
  )
  foreach ($n in $remove) {
    Get-AppxPackage -AllUsers -Name $n -ErrorAction SilentlyContinue | Remove-AppxPackage -AllUsers -ErrorAction SilentlyContinue
    Get-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -eq $n } | Remove-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue | Out-Null
  }
  Ok 'apps desnecessarias removidas'
  # OneDrive (it asks to sign in and syncs in the background).
  Get-Process OneDrive -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  foreach ($od in "$env:SystemRoot\System32\OneDriveSetup.exe", "$env:SystemRoot\SysWOW64\OneDriveSetup.exe") { if (Test-Path $od) { Start-Process $od '/uninstall' -Wait -ErrorAction SilentlyContinue } }
  if ($winget) { winget uninstall --id Microsoft.OneDrive -e --silent --accept-source-agreements --disable-interactivity 2>$null | Out-Null }
  Ok 'OneDrive removido'

  # Copilot, Recall, widgets, web results in search, ads, tips and "finish setting up" screens.
  RegSet 'HKCU:\Software\Policies\Microsoft\Windows\WindowsCopilot' 'TurnOffWindowsCopilot' 1
  RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsCopilot' 'TurnOffWindowsCopilot' 1
  RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsAI' 'DisableAIDataAnalysis' 1
  RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Dsh' 'AllowNewsAndInterests' 0
  RegSet 'HKCU:\Software\Policies\Microsoft\Windows\Explorer' 'DisableSearchBoxSuggestions' 1
  RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent' 'DisableWindowsConsumerFeatures' 1
  RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent' 'DisableSoftLanding' 1
  RegSet 'HKCU:\Software\Policies\Microsoft\Windows\CloudContent' 'DisableWindowsSpotlightFeatures' 1
  $cdm = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'
  foreach ($v in 'ContentDeliveryAllowed', 'OemPreInstalledAppsEnabled', 'PreInstalledAppsEnabled', 'SilentInstalledAppsEnabled', 'SoftLandingEnabled', 'SystemPaneSuggestionsEnabled', 'SubscribedContent-310093Enabled', 'SubscribedContent-338388Enabled', 'SubscribedContent-338389Enabled', 'SubscribedContent-338393Enabled', 'SubscribedContent-353694Enabled', 'SubscribedContent-353696Enabled', 'RotatingLockScreenOverlayEnabled') { RegSet $cdm $v 0 }
  RegSet 'HKCU:\Software\Microsoft\Windows\CurrentVersion\UserProfileEngagement' 'ScoobeSystemSettingEnabled' 0
  RegSet 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' 'Start_IrisRecommendations' 0
  RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection' 'AllowTelemetry' 1
  RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection' 'DoNotShowFeedbackNotifications' 1
  RegSet 'HKCU:\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo' 'Enabled' 0
  # Windows' own pop-ups on the TV (Wolf TV shows its own notifications).
  RegSet 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications' 'ToastEnabled' 0
  # Edge (Netflix, YouTube TV...): no first-run pages, no sidebar, not running in the background.
  $edge = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'
  RegSet $edge 'HideFirstRunExperience' 1; RegSet $edge 'HubsSidebarEnabled' 0; RegSet $edge 'BackgroundModeEnabled' 0
  RegSet $edge 'StartupBoostEnabled' 0; RegSet $edge 'ShowRecommendationsEnabled' 0; RegSet $edge 'PersonalizationReportingEnabled' 0
  RegSet $edge 'DefaultBrowserSettingEnabled' 0; RegSet $edge 'EdgeShoppingAssistantEnabled' 0; RegSet $edge 'SpotlightExperiencesAndRecommendationsEnabled' 0
  Ok 'sem Copilot, anuncios, dicas nem pop-ups'
}

# ------------------------------------------------------------- 4. TV settings
Step 4 'Definicoes de TV'
# The right time (a wrong clock makes every secure site, and so every picture, fail).
tzutil /s 'GMT Standard Time' 2>$null
Set-Service w32time -StartupType Automatic -ErrorAction SilentlyContinue
Start-Service w32time -ErrorAction SilentlyContinue
w32tm /resync /force 2>$null | Out-Null
RegSet 'HKLM:\SYSTEM\CurrentControlSet\Services\tzautoupdate' 'Start' 3
Ok "relogio certo: $(Get-Date -Format 'dd/MM/yyyy HH:mm')"
powercfg /hibernate off | Out-Null
powercfg /change standby-timeout-ac 0 | Out-Null
powercfg /change monitor-timeout-ac 0 | Out-Null
powercfg /change hibernate-timeout-ac 0 | Out-Null
$high = (powercfg /list | Select-String '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c')
if ($high) { powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c | Out-Null }
Ok 'sem hibernar nem desligar o ecra (a Wolf TV faz o standby)'
# Game Bar opens with the controller's PS / Xbox button: off (the PS button is Wolf TV's).
RegSet 'HKCU:\Software\Microsoft\GameBar' 'UseNexusForGameBarEnabled' 0
RegSet 'HKCU:\Software\Microsoft\GameBar' 'ShowStartupPanel' 0
RegSet 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR' 'AppCaptureEnabled' 0
RegSet 'HKCU:\System\GameConfigStore' 'GameDVR_Enabled' 0
RegSet 'HKCU:\Software\Microsoft\GameBar' 'AutoGameModeEnabled' 1
Ok 'Game Bar desligada, Modo de Jogo ligado'
# No lock screen; no "Sticky Keys?" pop-up.
RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization' 'NoLockScreen' 1
RegSet 'HKCU:\Control Panel\Accessibility\StickyKeys' 'Flags' '506' 'String'
# Windows Update: never restarts by itself while someone is signed in.
RegSet 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU' 'NoAutoRebootWithLoggedOnUsers' 1
RegSet 'HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings' 'ActiveHoursStart' 8
RegSet 'HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings' 'ActiveHoursEnd' 2
# Installing from Wolf Store with the controller: no "Allow changes?" box that only a mouse can answer.
RegSet 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' 'ConsentPromptBehaviorAdmin' 0
RegSet 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' 'PromptOnSecureDesktop' 0
Ok 'sem ecra de bloqueio; o Windows Update nao reinicia sozinho'

# ------------------------------------------------------------ 5. console mode
Step 5 'Ligar direto na Wolf TV'
if ($NoShell) { Warn 'saltado (-NoShell)' }
elseif (-not (Test-Path "$Root\WolfShell.exe")) { Warn 'sem WolfShell: a Wolf TV abre no arranque como app normal'; RegSet 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' 'Wolf TV' "`"$Exe`"" 'String' }
else {
  $user = $env:USERNAME
  Write-Host ''
  Write-Host "   Para o PC entrar sozinho na conta '$user', escreve a palavra-passe do Windows." -ForegroundColor White
  Write-Host '   (Se a conta nao tem palavra-passe, carrega so no Enter. Fica guardada cifrada pelo Windows.)' -ForegroundColor Gray
  $sec = Read-Host '   Palavra-passe' -AsSecureString
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  # Accounts that sign in with a PIN only (Windows Hello) need this for automatic sign-in.
  RegSet 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\PasswordLess\Device' 'DevicePasswordLessBuildVersion' 0
  $wl = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
  $done = $false
  if ($plain) {
    # Sysinternals Autologon (Microsoft): keeps the password as an encrypted LSA secret, not as text.
    try {
      $zip = Join-Path $env:TEMP 'Autologon.zip'
      Invoke-WebRequest -UseBasicParsing 'https://download.sysinternals.com/files/AutoLogon.zip' -OutFile $zip
      Expand-Archive $zip -DestinationPath (Join-Path $Root 'autologon') -Force
      $domain = $env:USERDOMAIN
      Start-Process (Join-Path $Root 'autologon\Autologon64.exe') -ArgumentList "`"$user`" `"$domain`" `"$plain`" /accepteula" -Wait -WindowStyle Hidden
      $done = ((Get-ItemProperty $wl -ErrorAction SilentlyContinue).AutoAdminLogon -eq '1')
    } catch {}
  } else {
    RegSet $wl 'AutoAdminLogon' '1' 'String'; RegSet $wl 'DefaultUserName' $user 'String'; RegSet $wl 'DefaultPassword' '' 'String'
    RegSet $wl 'DefaultDomainName' $env:USERDOMAIN 'String'
    $done = $true
  }
  $plain = $null
  if ($done) { Ok "entra sozinho na conta $user" } else { Warn 'o inicio de sessao automatico nao ficou ativo (o Windows vai pedir a palavra-passe ao ligar)' }
  # Wolf TV instead of the desktop, for this user only (the other accounts keep the normal Windows).
  RegSet 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Winlogon' 'Shell' "$Root\WolfShell.exe" 'String'
  Remove-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'Wolf TV' -ErrorAction SilentlyContinue
  Ok 'ao ligar o PC aparece logo a Wolf TV (o ambiente de trabalho do Windows nunca aparece)'
}

if ($Update) {
  Stop-Transcript | Out-Null
  Write-Host ''
  Write-Host '  Wolf TV atualizada!' -ForegroundColor Green
  $shell = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Winlogon' -ErrorAction SilentlyContinue).Shell
  if ($shell -like '*WolfShell*') { Start-Process "$Root\WolfShell.exe"; Write-Host '  A Wolf TV vai abrir agora.' }
  else { Write-Host "  Para voltar a TV: duplo clique em 'Back to Wolf TV' no ambiente de trabalho." }
  Read-Host '  Enter para fechar'
  exit 0
}
Write-Host ''
Write-Host '  Pronto!' -ForegroundColor Green
Write-Host '  Ambiente de trabalho do Windows (para manutencao): Wolf TV > Developer Mode > Windows desktop.'
Write-Host "  Para voltar: abre 'Back to Wolf TV' em $Root."
Write-Host '  Emergencia: Ctrl+Shift+Esc abre o Gestor de Tarefas em qualquer altura.'
Stop-Transcript | Out-Null
Write-Host ''
$r = Read-Host '  Reiniciar agora? (S/n)'
if ($r -notmatch '^[nN]') { Restart-Computer -Force }
