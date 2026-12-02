# SuperMap ClientX 二三�?Vue3 Demo

基于 Vue 3 + Vite + TypeScript �?SuperMap ClientX 演示工程。ClientX 通过 npm �?`@supermapgis/clientx` 引入，配套官�?Vite 插件处理 WASM、Worker、Widgets CSS 等运行时静态资源�?
使用单个 ClientX Viewer 在三维、二维、平面三种场景模式间切换，包含底图、服务加载、点线面绘制、查询、测量与常用分析�?
## 1. 安装

要求 Node.js 20+（官�?Vite 插件要求）�?
```bash
npm install
npm run dev
```

默认开发地址：`http://localhost:5173/`�?
构建与类型检查：

```bash
npm run typecheck
npm run build
npm run preview
```

## 2. ClientX npm 接入

依赖�?
```json
{
  "dependencies": {
    "@supermapgis/clientx": "^1.0.4"
  },
  "devDependencies": {
    "@supermapgis/vite-plugin-loadsdk": "^1.0.0"
  },
  "overrides": {
    "@zip.js/zip.js": "2.7.57",
    "xlsx": "https://cdn.sheetjs.com/xlsx-0.19.3/xlsx-0.19.3.tgz"
  }
}
```

`vite.config.ts`�?
```ts
import SuperMapLoadSDKVitePlugin from '@supermapgis/vite-plugin-loadsdk'

export default defineConfig({
  base: './',
  plugins: [vue(), SuperMapLoadSDKVitePlugin({ target: 'clientx' })],
})
```

业务代码�?
```ts
import * as ClientX from '@supermapgis/clientx'

const viewer = new ClientX.Viewer('Container', {})
```

本工程统一�?`src/clientx/runtime.ts` 做静态导入，其他模块通过 `getClientX()` 访问，便于统一替换命名空间�?
插件会自动完成：

- 注入 `window.SUPERMAP3D_BASE_URL`
- 注入 Widgets CSS
- 开�?预览服务器代�?`/ClientX/` 静态资�?- 构建后复�?`Assets / Workers / ThirdParty / Widgets / language` 等运行时资源�?`dist/ClientX/`

> 首次安装包体积较大（�?75 MB 解压后），构建产物也会包�?SDK 静态资源。部署时不要只拷�?`dist/assets`，需要保�?`dist/ClientX/`�?
## 3. 功能

### 二三�?
- `三维`：`SceneMode.SCENE3D`
- `二维`：`SceneMode.SCENE2D`
- `平面`：`SceneMode.COLUMBUS_VIEW`
- 二维/平面模式下自动隐�?S3M 三维图层，切回三维恢复�?
### 底图与服�?
- 默认底图�?`VITE_BASEMAP_SERVICE` 指定，数据服务（要素叠加）由 `VITE_DATA_SERVICE` 指定
- 地图服务也可手动叠加为图�?- MVT 矢量瓦片服务
- S3M 三维场景服务（`scene.open`�?- 图层显隐、定位、移除（可移除类型）

默认服务地址�?
| 配置 | 默认�?|
|---|---|
| iServer | `https://iserver.supermap.io` |
| 默认底图 | `https://iserver.supermap.io/iserver/services/map-china/rest/maps/China_4326` |
| 地图服务 | `http://10.32.20.103:8090/iserver/services/map-SuperMap/rest/maps/Linfen_CGCS2000` |
| 数据服务 | �?|
| 三维场景 | `https://www.supermapol.com/realspace/services/3D-bjBaiMo-2/rest/realspace` |
| MVT | �?|
| 地形 | �?|

公共示例服务可能较慢或受 CORS 影响，加载失败会在右下角提示，不影响绘制、测量和本地查询�?
> `iserver.supermap.io` 的公网示例服务在部分网络环境下会拒绝浏览器跨域请求（CORS/502）。生产或内网演示建议把设置面板中的默认底图替换为已开�?CORS �?iServer 地址，例�?`http://localhost:8090/iserver/services/...`�?
### 绘制

- 点：点击地图添加，可连续添加�?- �?面：左键添加节点�?*右键结束**，`Esc` 取消当前图形�?- 绘制结果可删除、清空、导�?GeoJSON�?
### 查询

- 点击查询统一支持：Entity、S3M 对象属性�?D Tiles 要素、MVT 渲染要素�?- 查询结果展示属性表，并高亮选中对象�?
### 测量

- 距离：按测地线逐段累加�?- 面积：按经纬度球面计算�?- 左键加点，右键结束，`Esc` 取消�?
### 分析

- 缓冲区：点击选点或使用最后一个绘制要素，半径可调�?- 可视域：仅三维，依赖 `ClientX.ViewShed3D`�?- 日照：仅三维，依�?`scene.sunlightAnalysis`�?- 坡度坡向：仅三维，需要地形服务�?
## 4. 配置

优先级：`localStorage` > `.env` > 默认值�?
设置面板保存的配置写�?`localStorage`，键名：`supermap-clientx-demo-config`�?
也可以复�?`.env.example` �?`.env`�?
```text
VITE_ISERVER_BASE=https://iserver.supermap.io
VITE_BASEMAP_SERVICE=https://iserver.supermap.io/iserver/services/map-china/rest/maps/China_4326
VITE_MAP_SERVICE=http://10.32.20.103:8090/iserver/services/map-SuperMap/rest/maps/Linfen_CGCS2000
VITE_DATA_SERVICE=
VITE_MVT_SERVICE=
VITE_SCENE_SERVICE=https://www.supermapol.com/realspace/services/3D-bjBaiMo-2/rest/realspace
VITE_TERRAIN_SERVICE=
```

说明�?
- 地图/场景地址保存后，在下一次加载对应服务时生效�?- 地形服务�?Viewer 初始化时创建，修改后需要刷新页面�?- 地形默认�?iServer TIN 地形处理（`isSct: true`）。如使用 STK 地形，请�?`src/clientx/viewerStore.ts` 中调整�?
## 5. 目录

```text
src/
├─ clientx/           ClientX 接入、Viewer、坐标、拾取、交互工�?├─ composables/       图层、绘制、查询、测量、分析、Toast
├─ components/        Viewer、面板、状态栏、结果表
├─ config/            服务配置
├─ types/             ClientX 全局声明
└─ utils/             turf/格式�?下载工具
public/
└─ data/              示例 GeoJSON
```

## 6. 操作提示

- 绘制/测量完成�?**右键**，不要双击（避免�?Viewer 默认双击缩放冲突）�?- `Esc`：当前图形未完成时取消图形；无未完成图形时退出工具�?- 工具互斥：启动新工具会自动停止上一个工具�?- 二维模式�?S3M 图层不可见，三维分析按钮禁用�?
## 7. 已知限制

- ClientX npm 包版本以 `^1.0.4` 为基线；`ViewShed3D`、`sunlightAnalysis`、`SlopeSetting` 均做能力检测，版本差异只影响对应分析�?- MVT 图层只支持显隐，不做移除（ClientX 未提供明确移�?API）�?- 缓冲区使�?`@turf/turf` 在客户端计算，适合演示；生产环境需按项目坐标系与精度要求调整�?- 查询未接 iServer 数据服务，使用点击拾�?+ 本地 GeoJSON 筛选�?- 不包含登录、权限、数据编辑、专题图、路径规划、通视、剖面分析�?
## 8. 常见问题

### 依赖更新后页面没有变�?
```bash
rmdir /s /q node_modules\.vite
npm run dev -- --force
```

### 构建后部署出�?WASM / Worker 404

确认部署时保留了 `dist/ClientX/`，且 Vite `base` 与插�?`baseUrl` 一致�?
### WebGL / WebGPU 不可�?
启用浏览器硬件加速，或换用支�?WebGL2 / WebGPU 的浏览器�?