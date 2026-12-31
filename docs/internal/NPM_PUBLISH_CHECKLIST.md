# NPM 发布检查清单

> 指标数字以 [`../STATUS.md`](../STATUS.md) 为准，本文件不重复记录具体数值，避免再次漂移。

## 发布前验证

### 1. 确认所有测试通过

```bash
npm test
```

✅ 预期：0 failed（跳过数为平台条件性跳过，见 STATUS.md 说明）

### 2. 确认类型检查通过

```bash
npx tsc --noEmit
```

✅ 预期：0 errors（strict 全开）

### 3. 确认代码质量检查

```bash
npm run lint
```

✅ 预期：0 errors / 0 warnings（以 STATUS.md 实测为准）

### 4. 确认构建成功

```bash
npm run build
```

✅ 检查 `dist/` 目录是否包含编译后的文件

### 5. 验证打包内容

```bash
npm pack --dry-run
```

✅ 确认只包含必要文件（`dist/`、`docs/`、`README.md`、`LICENSE`、`package.json`）
✅ 确认没有包含 `src/`、`.github/`、测试文件等开发文件
✅ 确认文件列表与 `package.json` 的 `files` 字段一致

---

## 发布步骤

> 注意：本机默认 registry 是 `https://registry.npmmirror.com`（镜像站，不能发布）。
> 发布必须显式指定官方源。

### 首次发布（推荐先用 --dry-run）

```bash
# 1. 确保已登录官方 registry
npm whoami --registry=https://registry.npmjs.org
# 如果未登录：npm login --registry=https://registry.npmjs.org

# 2. 干跑（不实际发布，只检查）
npm publish --dry-run --registry=https://registry.npmjs.org

# 3. 实际发布
npm publish --registry=https://registry.npmjs.org

# 如果是 scoped package 且想公开
npm publish --access public --registry=https://registry.npmjs.org
```

### 验证发布成功

```bash
# 检查 npm 上的包信息
npm view cy

# 尝试安装
npm install -g cy

# 验证命令可用
cy --version
```

---

## 发布后

### 1. 创建 Git Tag

```bash
git tag v<版本号>
git push origin v<版本号>
```

### 2. 创建 GitHub Release

在 GitHub 上基于 tag 创建 release，内容取自 `docs/CHANGELOG.md` 对应版本条目。

### 3. 更新文档

- 在 README.md 中更新安装说明：`npm install -g cy`
- 更新 STATUS.md 中的“npm 发布状态”

---

## 常见问题

### 发布失败：403 Forbidden

- 确认已登录：`npm whoami --registry=https://registry.npmjs.org`
- 确认包名未被占用：`npm view cy`
- 如果包名已存在但不是你的，需要改名或使用 scoped package：`@your-username/cy`

### 包名冲突

如果 `cy` 已被占用，考虑：

- 使用 scoped package：`@davidjlyoung1985-byte/codeyang`
- 更改包名（需同步更新 package.json 的 `name` 字段）

### 版本冲突

- 不能发布已存在的版本
- 使用 `npm version patch/minor/major` 自动更新版本号

---

## 当前状态

- ✅ 测试、类型检查、Lint、构建通过（实测值见 STATUS.md）
- ✅ `.npmignore` 已配置
- ✅ `package.json` `files` 字段已配置
- ✅ `npm pack --dry-run` 校验通过（75 个文件，约 1.2 MB）
- ⏳ **待执行：`npm login` + `npm publish --registry=https://registry.npmjs.org`**
