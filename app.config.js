const mapTilerApiKey =
  process.env.MAPTILER_API_KEY ?? "IQsTFrK7Wq2pSRA2xRAu";

const mapTilerMapId =
  process.env.MAPTILER_MAP_ID ?? "streets-v2";

export default ({ config }) => {
  return {
    ...config,

    plugins: [
      "expo-audio",
      [
        "expo-notifications",
        {
          sounds: ["./assets/emergency_ringtone.wav"]
        }
      ]
    ],

    extra: {
      ...config.extra,
      mapTilerApiKey,
      mapTilerMapId
    }
  };
};
