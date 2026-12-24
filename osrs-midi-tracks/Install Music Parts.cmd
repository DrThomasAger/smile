@echo off
rem One click install of Music Parts into RuneLite.
rem Downloads the plugin into .runelite\sideloaded-plugins and makes a desktop shortcut that opens RuneLite with it loaded.
set P=%USERPROFILE%\.runelite\sideloaded-plugins
if not exist "%P%" mkdir "%P%"
curl -sSfLo "%P%\music-parts-1.0.jar" https://raw.githubusercontent.com/DrThomasAger/smile/main/osrs-midi-tracks/dist/music-parts-1.0.jar || (echo Download did not finish, run this again & pause & exit /b 1)
set R=%LOCALAPPDATA%\RuneLite\RuneLite.exe
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\RuneLite Music Parts.lnk');$s.TargetPath='%R%';$s.Arguments='--developer-mode';$s.Save()"
echo Music Parts is installed. Opening RuneLite with it now.
start "" "%R%" --developer-mode
