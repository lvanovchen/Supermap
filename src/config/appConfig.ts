export interface AppConfig {
  iserverBase: string;
  basemapService: string;
  mapService: string;
  dataService: string;
  dataSourceName: string;
  dataDatasets: string[];
  mvtService: string;
  sceneService: string;
  terrainService: string;
}

export interface InitialView {
  lon: number;
  lat: number;
  height: number;
}

export interface AppConfigState extends AppConfig {
  initialView: InitialView;
}

const STORAGE_KEY = "supermap-clientx-demo-config";

const env = import.meta.env;

/** 把逗号分隔字符串或数组统一成去空的字符串数组。 */
function parseList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export const defaultConfig: AppConfigState = {
  iserverBase: env.VITE_ISERVER_BASE,
  basemapService: env.VITE_BASEMAP_SERVICE,
  mapService: env.VITE_MAP_SERVICE,
  dataService: env.VITE_DATA_SERVICE,
  dataSourceName: env.VITE_DATA_DATASOURCE || "",
  dataDatasets: parseList(env.VITE_DATA_DATASETS),
  mvtService: env.VITE_MVT_SERVICE || "",
  sceneService: env.VITE_SCENE_SERVICE,
  terrainService: env.VITE_TERRAIN_SERVICE || "",
  initialView: {
    lon: 121.465652,
    lat: 31.313442,
    height: 2_000,
  },
};

function normalize(
  raw: Partial<AppConfigState> | null | undefined,
): AppConfigState {
  const merged = {
    ...defaultConfig,
    ...(raw || {}),
    initialView: {
      ...defaultConfig.initialView,
      ...(raw?.initialView || {}),
    },
  };

  return {
    iserverBase: String(merged.iserverBase || ""),
    basemapService: String(
      merged.basemapService || defaultConfig.basemapService || "",
    ),
    mapService: String(merged.mapService || ""),
    dataService: String(merged.dataService || ""),
    dataSourceName: String(merged.dataSourceName || ""),
    dataDatasets: parseList(merged.dataDatasets),
    mvtService: String(merged.mvtService || ""),
    sceneService: String(merged.sceneService || ""),
    terrainService: String(merged.terrainService || ""),
    initialView: merged.initialView,
  };
}

export function loadConfig(): AppConfigState {
  if (typeof window === "undefined") return normalize(defaultConfig);

  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    if (!text) return normalize(defaultConfig);
    return normalize(JSON.parse(text) as Partial<AppConfigState>);
  } catch {
    return normalize(defaultConfig);
  }
}

export function saveConfig(config: AppConfigState): AppConfigState {
  const next = normalize(config);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function resetConfig(): AppConfigState {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY);
  }
  return normalize(defaultConfig);
}

export const appConfig = loadConfig();
