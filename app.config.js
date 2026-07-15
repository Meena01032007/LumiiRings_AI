const mapTilerApiKey =
  process.env.MAPTILER_API_KEY ?? "IQsTFrK7Wq2pSRA2xRAu";

const mapTilerMapId =
  process.env.MAPTILER_MAP_ID ?? "streets-v2";

export default ({ config }) => {
  return {
    ...config,

    plugins: [
      "expo-asset",

      [
        "expo-splash-screen",
        {
          image: "./assets/splash_icon.png",
          imageWidth: 300,
          resizeMode: "cover",
          backgroundColor: "#ffffff"
        }
      ],

      "expo-video",

      [
        "expo-location",
        {
          locationAlwaysAndWhenInUsePermission:
            "Allow Lumiiring to use your location for background SOS tracking.",
          isAndroidBackgroundLocationEnabled: true
        }
      ],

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
