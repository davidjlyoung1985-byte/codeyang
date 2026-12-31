# Build and test the Docker image

# Stop script on first error
set -e

echo "🐳 Building CY Docker image..."
docker build -t cy:latest .

echo ""
echo "✅ Build successful!"
echo ""
echo "📦 Image size:"
docker images cy:latest

echo ""
echo "🧪 Testing the image..."
docker run --rm cy:latest --version

echo ""
echo "✨ Docker image is ready!"
echo ""
echo "Usage:"
echo "  docker run -it -e CY_API_KEY=\$API_KEY cy:latest"
echo "  or"
echo "  docker-compose up -d"
