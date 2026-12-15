# ZimaOS JSON Schema 使用指南

本文面向编写和维护 ZimaOS 应用 Compose 文件的开发者，介绍如何使用本仓库发布的 JSON Schema 获得：

- VS Code 中的字段补全、枚举提示和字段说明；
- 编辑过程中的 YAML 语法与 Schema 规则检查；
- 本地命令行 lint；
- Pull Request 和分支推送时的 CI 校验。

JSON Schema 只能检查文档结构、字段类型、必填字段、枚举和部分格式约束。Schema 校验通过并不代表容器镜像存在、端口映射正确、应用能够启动或数据能够持久化。提交应用前还应执行 `docker compose config`、仓库构建和必要的运行测试。

## 选择 Schema

本仓库发布以下 ZimaApp v2 Schema：

| Schema                      | 使用场景                              | 主要区别                                         |
| --------------------------- | ------------------------------------- | ------------------------------------------------ |
| `repository.schema.json`    | 提交到 ZimaOS 应用仓库的 Compose 文件 | 必须包含顶层 `x-casaos` 和规范化的 `x-casaos.id` |
| `zimaapp-v2app.schema.json` | 一般用途的 ZimaApp v2 Compose 文件    | 顶层 `x-casaos` 和 `x-casaos.id` 均可选          |
| `x-casaos.schema.json`      | 单独校验一个 `x-casaos` 对象          | 不校验完整 Compose 文件                          |

编写应用仓库中的正式应用清单时，优先使用更严格的 `repository.schema.json`。只有在处理并非用于仓库提交的通用 Compose 文件时，才使用 `zimaapp-v2app.schema.json`。

线上地址如下：

```text
https://schema.zimaos.com/schema/zimaapp/v2/repository.schema.json
https://schema.zimaos.com/schema/zimaapp/v2/zimaapp-v2app.schema.json
https://schema.zimaos.com/schema/zimaapp/v2/x-casaos.schema.json
```

这些 Schema 通过相对 `$ref` 引用同目录的 ZimaApp Schema 和固定版本的 Compose Schema。因此离线使用时，应保留完整的 `schema/` 目录结构，不要只下载一个 JSON 文件。

## VS Code 语法提示与检查

### 安装插件

安装以下 VS Code 插件：

1. [YAML by Red Hat](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml)，插件 ID 为 `redhat.vscode-yaml`。这是必需插件，负责 YAML 解析、Schema 关联、字段补全、悬浮说明和校验诊断。
2. [Error Lens](https://marketplace.visualstudio.com/items?itemName=usernamehw.errorlens)，插件 ID 为 `usernamehw.errorlens`。这是可选插件，用于将 Red Hat YAML 产生的错误和警告直接显示在对应行末。

Error Lens 本身不解析 YAML，也不执行 Schema 校验。未安装 Error Lens 时，Red Hat YAML 的检查结果仍会显示为波浪线，并出现在 VS Code 的 **Problems** 面板中。

团队可以在应用仓库中添加 `.vscode/extensions.json`，向成员推荐插件：

```json
{
  "recommendations": ["redhat.vscode-yaml", "usernamehw.errorlens"]
}
```

### 方式一：在单个文件中指定 Schema

在 Compose 文件第一行添加 `yaml-language-server` modeline。用于应用仓库提交时：

```yaml
# yaml-language-server: $schema=https://schema.zimaos.com/schema/zimaapp/v2/repository.schema.json

services:
  app:
    image: ghcr.io/example/demo:1.0.0
    ports:
      - "8080:8080"

x-casaos:
  id: com.example.demo
  main: app
  port_map: "8080"
  scheme: http
```

用于一般 v2App Compose 文件时：

```yaml
# yaml-language-server: $schema=https://schema.zimaos.com/schema/zimaapp/v2/zimaapp-v2app.schema.json
```

modeline 的优点是 Schema 选择跟随文件进入版本控制，不依赖每位开发者的个人设置。输入 `x-casaos:` 后按 `Ctrl+Space`，VS Code 会根据 Schema 提示可用字段；将鼠标悬停在字段上，可以查看字段说明。

modeline 中的相对路径从当前 YAML 文件所在目录解析，而不是从 VS Code 工作区根目录解析。例如：

```text
project/
├── schema/
│   └── zimaapp/v2/repository.schema.json
└── apps/demo/docker-compose.yml
```

`apps/demo/docker-compose.yml` 应使用：

```yaml
# yaml-language-server: $schema=../../schema/zimaapp/v2/repository.schema.json
```

### 方式二：按文件路径批量关联 Schema

如果仓库中有很多 Compose 文件，不希望逐个添加 modeline，可以在工作区的 `.vscode/settings.json` 中配置 `yaml.schemas`：

```jsonc
{
  "yaml.validate": true,
  "yaml.completion": true,
  "yaml.hover": true,
  "yaml.schemas": {
    "https://schema.zimaos.com/schema/zimaapp/v2/repository.schema.json": [
      "apps/*/docker-compose.yml",
      "apps/*/compose.yaml",
      "apps/*/compose.yml",
    ],
    "https://schema.zimaos.com/schema/zimaapp/v2/zimaapp-v2app.schema.json": [
      "examples/**/*.yaml",
      "examples/**/*.yml",
    ],
  },
}
```

请根据实际目录修改 glob，并避免让同一个文件同时匹配两个 Profile。`yaml.schemas` 中的本地相对 Schema 路径从单根 VS Code 工作区的根目录解析。例如，将本仓库的完整 `schema/` 目录复制或固定到项目的 `.schemas/zimaos/schema/` 后，可以使用：

```jsonc
{
  "yaml.schemas": {
    ".schemas/zimaos/schema/zimaapp/v2/repository.schema.json": ["apps/*/docker-compose.yml"],
  },
}
```

当 modeline 和 `.vscode/settings.json` 同时存在时，modeline 的优先级更高。若 VS Code 使用了非预期 Schema，应先检查文件顶部是否已有 `$schema` 注释，并检查文件是否被多个 glob 匹配。

### 查看检查结果

Red Hat YAML 会在编辑时检查两类问题：

- YAML 语法错误，例如缩进错误、映射格式错误或重复结构问题；
- Schema 错误，例如缺少 `x-casaos.id`、字段类型错误、`scheme` 不在 `http` 和 `https` 枚举中，或 Compose 字段不符合固定版本规范。

可以通过 **View > Problems** 打开 Problems 面板。安装 Error Lens 后，相同诊断还会显示在错误行末，便于立即定位。

如果远程 Schema 无法加载：

1. 在浏览器中确认 Schema URL 可以访问。
2. 检查 VS Code 的 `http.proxy` 和 `http.proxyStrictSSL` 设置。
3. 打开 VS Code 的 YAML 输出日志，确认失败的 URL。
4. 在受限或离线网络中改用完整的本地 `schema/` 目录。

## 本地命令行 lint

编辑器检查用于快速反馈，但合并前还应使用命令行工具执行可重复的校验。本文推荐 [`check-jsonschema`](https://check-jsonschema.readthedocs.io/)，它可以使用本地或远程 JSON Schema 校验 YAML 文件。

### 安装

建议固定工具版本，避免团队成员和 CI 使用不同规则：

```bash
python -m pip install "check-jsonschema==0.38.0"
```

也可以使用 `pipx` 隔离安装：

```bash
pipx install "check-jsonschema==0.38.0"
```

### 使用线上 Schema

校验一个应用仓库 Compose 文件：

```bash
check-jsonschema \
  --base-uri https://schema.zimaos.com/schema/zimaapp/v2/ \
  --schemafile https://schema.zimaos.com/schema/zimaapp/v2/repository.schema.json \
  apps/demo/docker-compose.yml
```

一次校验多个使用相同 Profile 的文件：

```bash
check-jsonschema \
  --base-uri https://schema.zimaos.com/schema/zimaapp/v2/ \
  --schemafile https://schema.zimaos.com/schema/zimaapp/v2/repository.schema.json \
  apps/demo/docker-compose.yml \
  apps/media/docker-compose.yml
```

VS Code 文件顶部的 modeline 只用于编辑器关联。`check-jsonschema` 不根据该注释自动选择 Schema，因此命令中仍需明确传入 `--schemafile`。本仓库发布的 Schema 使用相对 `$id` 和 `$ref`，还必须通过 `--base-uri` 指定 `repository.schema.json` 所在目录；目录 URL 末尾的 `/` 不能省略。

### 使用本地 Schema

Clone 本仓库后，可以直接引用发布目录，不需要初始化 submodule：

```bash
check-jsonschema \
  --base-uri "$(python -c 'from pathlib import Path; print(Path("../zimaos-schemas/schema/zimaapp/v2").resolve().as_uri() + "/")')" \
  --schemafile ../zimaos-schemas/schema/zimaapp/v2/repository.schema.json \
  apps/demo/docker-compose.yml
```

这里使用 Python 将本地 Schema 目录转换为绝对 `file://` URI，避免不同工作目录或路径中的空格影响 `$ref` 解析。如果 Schema 位于当前仓库的 `.schemas/zimaos/schema/`，请相应替换命令中的路径。

为了让 lint 在无网络环境中可靠运行，本地必须保留以下完整引用链：

```text
schema/
├── compose-go/v1.20.2/compose-spec.json
└── zimaapp/v2/
    ├── repository.schema.json
    ├── x-casaos.schema.json
    └── zimaapp-v2app.schema.json
```

不要移动其中某个文件而不同时调整 `$ref`。最简单、安全的方式是原样保留整个 `schema/` 目录。

## GitHub Actions CI

### 推荐配置：固定 Schema commit

线上 `/v2/` 地址便于开发，但其内容会随 Schema 发布更新。CI 应固定本仓库的完整 commit SHA，只有在团队主动升级时才改变校验规则。

下面的 workflow 会将本仓库 checkout 到 `.zimaos-schemas/`，然后校验 `apps/` 下受 Git 跟踪的 Compose 文件。将 `<ZIMAOS_SCHEMAS_COMMIT>` 替换为需要使用的完整 40 位 commit SHA。

```yaml
name: Validate ZimaOS manifests

on:
  pull_request:
    paths:
      - "apps/**/*.yaml"
      - "apps/**/*.yml"
      - ".github/workflows/validate-zimaos-manifests.yml"
  push:
    branches:
      - main
    paths:
      - "apps/**/*.yaml"
      - "apps/**/*.yml"
      - ".github/workflows/validate-zimaos-manifests.yml"

permissions:
  contents: read

jobs:
  schema:
    runs-on: ubuntu-latest
    steps:
      - name: Check out application repository
        uses: actions/checkout@v4

      - name: Check out fixed ZimaOS schemas
        uses: actions/checkout@v4
        with:
          repository: IceWhaleTech/zimaos-schemas
          ref: <ZIMAOS_SCHEMAS_COMMIT>
          path: .zimaos-schemas
          persist-credentials: false
          submodules: false

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip

      - name: Install schema validator
        run: python -m pip install "check-jsonschema==0.38.0"

      - name: Validate repository manifests
        shell: bash
        run: |
          mapfile -t manifests < <(
            git ls-files \
              'apps/*/docker-compose.yml' \
              'apps/*/compose.yaml' \
              'apps/*/compose.yml'
          )
          test "${#manifests[@]}" -gt 0
          schema_base="$(python -c 'from pathlib import Path; print(Path(".zimaos-schemas/schema/zimaapp/v2").resolve().as_uri() + "/")')"
          check-jsonschema \
            --base-uri "${schema_base}" \
            --schemafile .zimaos-schemas/schema/zimaapp/v2/repository.schema.json \
            "${manifests[@]}"
```

这里显式设置 `submodules: false`，因为用户只需要父仓库中已经发布的 `schema/` 普通目录，不需要读取 Schema 生成器使用的私有 submodule。

如果应用清单不在 `apps/*/` 下，请同时修改 workflow 的 `paths` 和 `git ls-files` 模式。不同 Profile 的文件应放在不同校验步骤中，分别传入对应的 `--schemafile`。

### 简化配置：直接使用线上 Schema

如果暂时不要求固定 Schema 版本，可以省略第二次 checkout：

```yaml
- name: Validate repository manifest
  run: |
    check-jsonschema \
      --base-uri https://schema.zimaos.com/schema/zimaapp/v2/ \
      --schemafile https://schema.zimaos.com/schema/zimaapp/v2/repository.schema.json \
      apps/demo/docker-compose.yml
```

这种方式依赖 CI 的网络和线上 `/v2/` 当前内容，适合快速接入，不适合作为要求完全可复现的长期配置。

### 增加 Compose 解析检查

Schema 校验后，建议再运行 Docker Compose 自身的配置解析：

```yaml
- name: Render Compose configuration
  run: docker compose -f apps/demo/docker-compose.yml config --quiet
```

`docker compose config` 会执行 Compose 合并、变量插值和规范化，因此运行环境必须提供清单引用的 `env_file`、覆盖文件和必要环境变量。它不能代替 ZimaOS Schema 校验，因为标准 Compose 不理解 ZimaOS 对顶层 `x-casaos` 的必填和字段规则。

## 升级 Schema

使用线上 `/v2/` 地址的 VS Code 配置会自动获取当前发布内容。使用固定 commit 或本地副本时，升级步骤如下：

1. 阅读本仓库变更，确认新增约束、废弃字段和 Compose Schema 版本变化。
2. 更新 CI 中的 `IceWhaleTech/zimaos-schemas` commit SHA，或替换本地完整 `schema/` 目录。
3. 在本地运行 `check-jsonschema`，修复所有应用清单。
4. 运行 `docker compose config` 和仓库自身的构建检查。
5. 提交 Schema 版本更新和对应的应用清单修改。

不要在未审查差异的情况下自动跟随任意分支。固定版本使已有应用不会因为外部 Schema 更新而突然阻塞合并。

## 校验边界

完成上述检查后，可以准确地说“YAML 语法检查通过”或“ZimaOS Schema 校验通过”，但还不能据此声称应用已经能够部署。发布前仍应确认：

- 所有镜像 tag 存在，并支持声明的 CPU 架构；
- `x-casaos.main` 指向真实服务，`port_map` 与实际发布端口一致；
- 环境变量、密钥、`env_file` 和挂载源在安装环境中可用；
- 数据目录、权限、健康检查和启动依赖正确；
- 应用可以启动、访问、重启和升级，持久数据不会丢失。

完整的应用制作流程参见 [ZimaOS 应用移植指南](porting/application-porting.md) 和 [应用部署决策指南](deployment/application-deployment.md)。
