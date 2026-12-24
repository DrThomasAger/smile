@echo off
rem Builds Music Parts and places it in RuneLite's sideloaded-plugins folder.
cd /d %~dp0
call gradlew.bat jar 2>nul || gradle jar
if not exist "%USERPROFILE%\.runelite\sideloaded-plugins" mkdir "%USERPROFILE%\.runelite\sideloaded-plugins"
copy /y build\libs\music-parts-1.0.jar "%USERPROFILE%\.runelite\sideloaded-plugins\"
