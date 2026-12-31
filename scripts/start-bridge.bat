@echo off
chcp 65001 >nul
title CY ↔ Claude Code Bridge
echo.
echo  ╔══════════════════════════════════════════╗
echo  ║   CY ↔ Claude Code Bridge         ║
echo  ╚══════════════════════════════════════════╝
echo.
echo  Starting bridge server...
echo.

npx tsx src/bridge/server.ts

pause
