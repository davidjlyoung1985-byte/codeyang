@echo off
REM Build and test the Docker image (Windows)

echo 🐳 Building CY Docker image...
docker build -t cy:latest .

if %ERRORLEVEL% NEQ 0 (
    echo ❌ Build failed!
    exit /b 1
)

echo.
echo ✅ Build successful!
echo.
echo 📦 Image size:
docker images cy:latest

echo.
echo 🧪 Testing the image...
docker run --rm cy:latest --version

echo.
echo ✨ Docker image is ready!
echo.
echo Usage:
echo   docker run -it -e CY_API_KEY=%%API_KEY%% cy:latest
echo   or
echo   docker-compose up -d
