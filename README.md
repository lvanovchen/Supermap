# SuperMap ClientX ¤G¤T? Vue3 Demo

°ò¤_ Vue 3 + Vite + TypeScript ªº SuperMap ClientX ºt¥Ü¤uµ{¡CClientX ³q? npm ¥] `@supermapgis/clientx` ¤Ş¤J¡A°t®M©x¤è Vite ´¡¥ó‰]²z WASM¡BWorker¡BWidgets CSS µ¥`¦æ????·½¡C

¨Ï¥Î?ŸÄ ClientX Viewer ¦b¤T?¡B¤G?¡B¥­­±¤TÏú?´º¼Ò¦¡šV¤Á?¡A¥]§t©³?¡BªA‰U¥[?¡B˜ò?­±?¨î¡B¬d‰{¡B?¶qÉO±`¥Î¤ÀªR¡C

## 1. ¦wÆ

­n¨D Node.js 20+¡]©x¤è Vite ´¡¥ó­n¨D¡^¡C

```bash
npm install
npm run dev
```

Àq??‰Y¦a§}¡G`http://localhost:5173/`¡C

ÌÛ«ØÉO™W«¬?¬d¡G

```bash
npm run typecheck
npm run build
npm run preview
```

## 2. ClientX npm ±µ¤J

¨Ì?¡G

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

`vite.config.ts`¡G

```ts
import SuperMapLoadSDKVitePlugin from '@supermapgis/vite-plugin-loadsdk'

export default defineConfig({
  base: './',
  plugins: [vue(), SuperMapLoadSDKVitePlugin({ target: 'clientx' })],
})
```

²‰U¥N?¡G

```ts
import * as ClientX from '@supermapgis/clientx'

const viewer = new ClientX.Viewer('Container', {})
```

¥»¤uµ{‰s¤@¦b `src/clientx/runtime.ts` °µ???¤J¡A¨ä¥L¼ÒšÂ³q? `getClientX()` ??¡A«K¤_‰s¤@´À?©R¦WªÅšV¡C

´¡¥ó‰N¦Û‰V§¹¦¨¡G

- ª`¤J `window.SUPERMAP3D_BASE_URL`
- ª`¤J Widgets CSS
- ?‰Y??ªA‰U¾¹¥N²z `/ClientX/` ???·½
- ÌÛ«Ø¦ZÎ`¨î `Assets / Workers / ThirdParty / Widgets / language` µ¥`¦æ??·½¨ì `dist/ClientX/`

> ­º¦¸¦wÆ¥]Ê^??¤j¡]? 75 MB ¸Ñ?¦Z¡^¡AÌÛ«Ø?ª«¤]‰N¥]§t SDK ???·½¡C³¡¸p?¤£­n¥u«ş‹è `dist/assets`¡A»İ­n«O¯d `dist/ClientX/`¡C

## 3. ¥\¯à

### ¤G¤T?

- `¤T?`¡G`SceneMode.SCENE3D`
- `¤G?`¡G`SceneMode.SCENE2D`
- `¥­­±`¡G`SceneMode.COLUMBUS_VIEW`
- ¤G?/¥­­±¼Ò¦¡¤U¦Û‰V?ÂÃ S3M ¤T???¡A¤Á¦^¤T?«ìÎ`¡C

### ©³?ÉOªA‰U

- Àq?©³?¥Ñ `VITE_BASEMAP_SERVICE` «ü©w¡A?ÕuªA‰U¡]­n¯Àúê¥[¡^¥Ñ `VITE_DATA_SERVICE` «ü©w
- ¦a?ªA‰U¤]¥i¤â‰Vúê¥[???
- MVT ¥Ú¶q¥Ë¤ùªA‰U
- S3M ¤T??´ºªA‰U¡]`scene.open`¡^
- ????¡B©w¦ì¡B²¾°£¡]¥i²¾°£™W«¬¡^

Àq?ªA‰U¦a§}¡G

| °t¸m | Àq?­È |
|---|---|
| iServer | `https://iserver.supermap.io` |
| Àq?©³? | `https://iserver.supermap.io/iserver/services/map-china/rest/maps/China_4326` |
| ¦a?ªA‰U | `http://10.32.20.103:8090/iserver/services/map-SuperMap/rest/maps/Linfen_CGCS2000` |
| ?ÕuªA‰U | ÆÓ |
| ¤T??´º | `https://www.supermapol.com/realspace/services/3D-bjBaiMo-2/rest/realspace` |
| MVT | ÆÓ |
| ¦a§Î | ÆÓ |

¤½¦@¥Ü¨ÒªA‰U¥i¯à?ºC©Î¨ü CORS ¼v’à¡A¥[?¥¢?‰N¦b¥k¤U¨¤´£¥Ü¡A¤£¼v’à?¨î¡B?¶q©M¥»¦a¬d‰{¡C

> `iserver.supermap.io` ªº¤½ÊI¥Ü¨ÒªA‰U¦b³¡¤ÀÊI??¹Ò¤U‰N©Ú???¾¹¸ó°ì?¨D¡]CORS/502¡^¡C¥Í?©Î?ÊIºt¥Ü«Ø?§â‰z¸m­±ªO¤¤ªºÀq?©³?´À??¤w?ûD CORS ªº iServer ¦a§}¡A¨Ò¦p `http://localhost:8090/iserver/services/...`¡C

### ?¨î

- ˜ò¡G˜ò?¦a?²K¥[¡A¥i??²K¥[
- ?/­±¡G¥ª?²K¥[?˜ò¡A**¥k??§ô**¡A`Esc` ¨ú®ø?«e?§Î
- ?¨î?ªG¥i ç°£¡B²MªÅ¡B?¥X GeoJSON¡C

### ¬d‰{

- ˜ò?¬d‰{‰s¤@¤ä«ù¡GEntity¡BS3M ?¶H˜í©Ê¡B3D Tiles ­n¯À¡BMVT ´è¬V­n¯À
- ¬d‰{?ªG®i¥Ü˜í©Êªí¡A¦}°ª«G?¤¤?¶H¡C

### ?¶q

- ¶ZÖÃ¡G«ö?¦a?³v¬q²Ö¥[
- ­±?¡G«ö‰r‰o«×²y­±?ºâ
- ¥ª?¥[˜ò¡A¥k??§ô¡A`Esc` ¨ú®ø¡C

### ¤ÀªR

- ?ú}?¡G˜ò??˜ò©Î¨Ï¥Î³Ì¦Z¤@ŸÄ?¨î­n¯À¡A¥b?¥i?
- ¥i‰y°ì¡G?¤T?¡A¨Ì? `ClientX.ViewShed3D`
- ¤é·Ó¡G?¤T?¡A¨Ì? `scene.sunlightAnalysis`
- ©Y«×©Y¦V¡G?¤T?¡A»İ­n¦a§ÎªA‰U¡C

## 4. °t¸m

É¬¥ı?¡G`localStorage` > `.env` > Àq?­È¡C

‰z¸m­±ªO«O¦sªº°t¸m?¤J `localStorage`¡A?¦W¡G`supermap-clientx-demo-config`¡C

¤]¥i¥HÎ`¨î `.env.example` ? `.env`¡C

```text
VITE_ISERVER_BASE=https://iserver.supermap.io
VITE_BASEMAP_SERVICE=https://iserver.supermap.io/iserver/services/map-china/rest/maps/China_4326
VITE_MAP_SERVICE=http://10.32.20.103:8090/iserver/services/map-SuperMap/rest/maps/Linfen_CGCS2000
VITE_DATA_SERVICE=
VITE_MVT_SERVICE=
VITE_SCENE_SERVICE=https://www.supermapol.com/realspace/services/3D-bjBaiMo-2/rest/realspace
VITE_TERRAIN_SERVICE=
```

?©ú¡G

- ¦a?/?´º¦a§}«O¦s¦Z¡A¦b¤U¤@¦¸¥[???ªA‰U?¥Í®Ä
- ¦a§ÎªA‰U¦b Viewer ªì©l¤Æ??«Ø¡A­×§ï¦Z»İ­n¨ê·s‹ï­±
- ¦a§ÎÀq?? iServer TIN ¦a§Î‰]²z¡]`isSct: true`¡^¡C¦p¨Ï¥Î STK ¦a§Î¡A?¦b `src/clientx/viewerStore.ts` ¤¤?¾ã¡C

## 5. ¥Ø?

```text
src/
¢u¢w clientx/           ClientX ±µ¤J¡BViewer¡B§¤?¡B¬B¨ú¡B¥æ¤¬¤u¨ã
¢u¢w composables/       ??¡B?¨î¡B¬d‰{¡B?¶q¡B¤ÀªR¡BToast
¢u¢w components/        Viewer¡B­±ªO¡B???¡B?ªGªí
¢u¢w config/            ªA‰U°t¸m
¢u¢w types/             ClientX ¥ş§½‰\©ú
¢|¢w utils/             turf/®æ¦¡¤Æ/¤U?¤u¨ã
public/
¢|¢w data/              ¥Ü¨Ò GeoJSON
```

## 6. ¾Ş§@´£¥Ü

- ?¨î/?¶q§¹¦¨¦Z **¥k?**¡A¤£­nÈ?¡]Á×§KÉO Viewer Àq?È??©ñú}¬ğ¡^
- `Esc`¡G?«e?§Î¥¼§¹¦¨?¨ú®ø?§Î¡FÆÓ¥¼§¹¦¨?§Î?°h¥X¤u¨ã
- ¤u¨ã¤¬¥¸¡GûD‰V·s¤u¨ã‰N¦Û‰V°±¤î¤W¤@ŸÄ¤u¨ã
- ¤G?¼Ò¦¡¤U S3M ??¤£¥i‹å¡A¤T?¤ÀªR«ö?¸T¥Î¡C

## 7. ¤wª¾­­¨î

- ClientX npm ¥]ª©¥»¥H `^1.0.4` ?°ò?¡F`ViewShed3D`¡B`sunlightAnalysis`¡B`SlopeSetting` §¡°µ¯à¤O??¡Aª©¥»®tÉİ¥u¼v’à??¤ÀªR
- MVT ??¥u¤ä«ù??¡A¤£°µ²¾°£¡]ClientX ¥¼´£¨Ñ©úÚÌ²¾°£ API¡^
- ?ú}?¨Ï¥Î `@turf/turf` ¦b«È‹üºİ?ºâ¡AÓì¦Xºt¥Ü¡F¥Í??¹Ò»İ«ö?¥Ø§¤?¨tÉOºë«×­n¨D?¾ã
- ¬d‰{¥¼±µ iServer ?ÕuªA‰U¡A¨Ï¥Î˜ò?¬B¨ú + ¥»¦a GeoJSON ??
- ¤£¥]§tµn?¡B?­­¡B?Õu??¡B???¡B¸ô??¦E¡B³q‰y¡B­å­±¤ÀªR¡C

## 8. ±`‹å??

### ¨Ì?§ó·s¦Z‹ï­±?¦³‰Z¤Æ¡H

```bash
rmdir /s /q node_modules\.vite
npm run dev -- --force
```

### ÌÛ«Ø¦Z³¡¸p¥X? WASM / Worker 404

ÚÌ?³¡¸p?«O¯d¤F `dist/ClientX/`¡A¥B Vite `base` ÉO´¡¥ó `baseUrl` ¤@­P¡C

### WebGL / WebGPU ¤£¥i¥Î

ûD¥Î??¾¹µw¥ó¥[³t¡A©Î?¥Î¤ä«ù WebGL2 / WebGPU ªº??¾¹¡C
