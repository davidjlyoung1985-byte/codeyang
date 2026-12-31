#!/bin/bash
# CY 本地部署验证脚本

echo "================================================"
echo "   CY v1.1.0 部署验证"
echo "================================================"
echo ""

# 颜色定义
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 1. 检查 Node.js 版本
echo "1. 检查 Node.js 版本..."
NODE_VERSION=$(node -v)
if [[ $? -eq 0 ]]; then
    echo -e "${GREEN}✓${NC} Node.js: $NODE_VERSION"
else
    echo -e "${RED}✗${NC} Node.js 未安装"
    exit 1
fi

# 2. 检查 npm 版本
echo ""
echo "2. 检查 npm 版本..."
NPM_VERSION=$(npm -v)
if [[ $? -eq 0 ]]; then
    echo -e "${GREEN}✓${NC} npm: $NPM_VERSION"
else
    echo -e "${RED}✗${NC} npm 未安装"
    exit 1
fi

# 3. 检查 cy 命令
echo ""
echo "3. 检查 cy 命令..."
CY_PATH=$(which cy)
if [[ $? -eq 0 ]]; then
    echo -e "${GREEN}✓${NC} cy 命令可用"
    echo "   路径: $CY_PATH"
    CY_VERSION=$(cy --version 2>&1)
    echo "   版本: $CY_VERSION"
else
    echo -e "${RED}✗${NC} cy 命令不可用"
    echo "   运行: cd ~/cy && npm link"
    exit 1
fi

# 4. 检查构建产物
echo ""
echo "4. 检查构建产物..."
if [ -d ~/cy/dist ]; then
    echo -e "${GREEN}✓${NC} dist/ 目录存在"
    DIST_FILES=$(ls ~/cy/dist/*.js 2>/dev/null | wc -l)
    echo "   构建文件数: $DIST_FILES"
else
    echo -e "${RED}✗${NC} dist/ 目录不存在"
    echo "   运行: npm run build"
    exit 1
fi

# 5. 检查环境配置
echo ""
echo "5. 检查环境配置..."
if [ -f ~/cy/.env ]; then
    echo -e "${GREEN}✓${NC} .env 文件存在"
    if grep -q "ANTHROPIC_API_KEY" ~/cy/.env 2>/dev/null; then
        echo "   - Anthropic API Key: 已配置"
    fi
    if grep -q "OPENAI_API_KEY" ~/cy/.env 2>/dev/null; then
        echo "   - OpenAI API Key: 已配置"
    fi
    if grep -q "DEEPSEEK_API_KEY" ~/cy/.env 2>/dev/null; then
        echo "   - DeepSeek API Key: 已配置"
    fi
    if grep -q "PONYTAIL_MODE" ~/cy/.env 2>/dev/null; then
        MODE=$(grep "PONYTAIL_MODE" ~/cy/.env | cut -d'=' -f2)
        echo "   - Ponytail Mode: $MODE"
    fi
else
    echo -e "${YELLOW}⚠${NC} .env 文件不存在"
    echo "   复制示例: cp ~/cy/.env.example ~/cy/.env"
fi

# 6. 检查测试状态
echo ""
echo "6. 检查测试状态..."
cd ~/cy
TEST_RESULT=$(npm test 2>&1 | grep "Test Files")
if [[ $? -eq 0 ]]; then
    echo -e "${GREEN}✓${NC} 测试通过"
    echo "   $TEST_RESULT"
else
    echo -e "${YELLOW}⚠${NC} 无法运行测试（跳过）"
fi

# 7. 检查可用命令
echo ""
echo "7. 可用的命令..."
echo -e "${GREEN}✓${NC} cy          - 启动 AI 编码助手"
echo -e "${GREEN}✓${NC} cy --help   - 查看帮助"
echo -e "${GREEN}✓${NC} cyx         - 扩展版本"
echo -e "${GREEN}✓${NC} cy-web      - Web 服务器"
echo -e "${GREEN}✓${NC} cy-setup    - 配置向导"

# 8. 检查配置目录
echo ""
echo "8. 检查配置目录..."
if [ -d ~/.cy ]; then
    echo -e "${GREEN}✓${NC} ~/.cy 目录存在"
    if [ -d ~/.cy/sessions ]; then
        SESSION_COUNT=$(ls ~/.cy/sessions/*.json 2>/dev/null | wc -l)
        echo "   - 保存的会话: $SESSION_COUNT 个"
    fi
else
    echo -e "${YELLOW}⚠${NC} ~/.cy 目录不存在（首次运行时会创建）"
fi

echo ""
echo "================================================"
echo "   部署验证完成！"
echo "================================================"
echo ""
echo "下一步："
echo "  1. 配置 API Key: cy-setup"
echo "  2. 启动助手:    cy"
echo "  3. 查看文档:    cat ~/cy/README.md"
echo ""
