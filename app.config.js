export default {
  expo: {
    name: "MzansiSays",
    slug: "mzansisays",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    newArchEnabled: true,
    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#1c1a15",
    },
    ios: {
      supportsTablet: true,
      bundleIdentifier: "com.mzansisays.mzansisays",
      googleServicesFile: process.env.GOOGLE_SERVICE_INFO_PLIST,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
      config: {
        googleMapsApiKey: process.env.GOOGLE_API_KEY_IOS,
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#1c1a15",
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      package: "com.mzansisays.mzansisays",
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
      config: {
        googleMaps: {
          apiKey: process.env.GOOGLE_API_KEY_ANDROID,
        },
      },
      intentFilters: [
        {
          action: "VIEW",
          data: [
            {
              scheme: "mzansisays",
            },
          ],
          category: ["BROWSABLE", "DEFAULT"],
        },
      ],
    },
    web: {
      favicon: "./assets/favicon.png",
    },
    plugins: [
      "expo-secure-store",
      "@react-native-firebase/app",
      [
        "expo-build-properties",
        {
          ios: {
            useFrameworks: "static",
          },
        },
      ],
      "./withReactNativeMaps",
      [
        "expo-splash-screen",
        {
          backgroundColor: "#1c1a15",
          image: "./assets/splash-icon.png",
          resizeMode: "contain",
          android: {
            backgroundColor: "#1c1a15",
            image: "./assets/splash-icon-android.png",
            imageWidth: 800,
            resizeMode: "contain",
          },
        },
      ],
    ],
    extra: {
      eas: {
        projectId: "a3187a21-9550-4072-9fb1-03a7a9b559c7",
      },
    },
  },
};