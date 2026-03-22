import { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.ziggytechventures.speedspell",
  appName: "SpeedSpell",
  webDir: "out", // fallback for offline; primary is server.url below
  server: {
    // Load the live site — updates deploy without App Store release
    url: "https://speedspell.app",
    cleartext: false, // HTTPS only
    allowNavigation: ["speedspell.app"],
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#0A0A14",
    scrollEnabled: false,
  },
};

export default config;
