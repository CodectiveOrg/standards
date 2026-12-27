export type ConfigType = {
  preset: "base" | "react" | "nextjs";
  imports?: {
    libraries?: (string | string[])[];
    groups?: string[];
    aliases?: boolean;
  };
  css?: { allowFixedDimensions?: boolean };
  hooks?: boolean;
};

export function defineConfig(config: ConfigType): ConfigType {
  return config;
}
