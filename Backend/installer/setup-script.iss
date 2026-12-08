; -------------------------------------------------------------
; Payroll Management System - Windows Inno Setup Script
; Generates: Payroll_Setup_v1.0.exe
; -------------------------------------------------------------

#define MyAppName "Payroll Management System"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Softvision Solutions"
#define MyAppExeName "payroll-app.exe"

[Setup]
; Basic Setup Details
AppId={{E68A9F32-4411-4CE9-9B92-7E1A29D40F20}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\PayrollSystem
DefaultGroupName={#MyAppName}
OutputDir=..\dist-installer
OutputBaseFilename=Payroll_Setup_v1.0
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName} (v{#MyAppVersion})

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Dirs]
; Create ProgramData directory for secure licensing & data
Name: "{commonappdata}\PayrollSystem"; Permissions: authusers-modify

[Files]
; 1. The Main Compiled Backend Binary (.exe)
Source: "..\bin\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion

; 2. Default Configuration (.env)
Source: "..\.env"; DestDir: "{app}"; Flags: onlyifdoesntexist

; 3. Bundled React Frontend Build (Production)
Source: "..\..\Frontend\build\*"; DestDir: "{app}\Frontend\build"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
; Start Menu Shortcuts
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{group}\Uninstall {#MyAppName}"; Filename: "{uninstallexe}"

; Desktop Shortcut
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
; Option to launch the application immediately after setup completes
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Clean up runtime logs and cache on complete uninstall
Type: filesandordirs; Name: "{app}\logs"
Type: filesandordirs; Name: "{app}\tmp"
; Note: We intentionally preserve {commonappdata}\PayrollSystem\license.lic 
; so if the client updates/reinstalls, their license remains active!
