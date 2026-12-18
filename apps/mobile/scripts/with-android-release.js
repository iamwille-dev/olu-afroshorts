const { withAppBuildGradle } = require("expo/config-plugins");

module.exports = (config) => withAppBuildGradle(config, (mod) => {
  const src = mod.modResults.contents;
  if (src.includes("OLU_UPLOAD_STORE")) return mod;
  const release = /release \{\s*(?:\/\/[^\n]*\s*)*signingConfig signingConfigs\.debug/;
  if (!release.test(src) || !src.includes("signingConfigs {")) {
    throw new Error("Unexpected Android release signing template");
  }
  mod.modResults.contents = src.replace("signingConfigs {", `signingConfigs {
        release {
            def uploadStore = System.getenv("OLU_UPLOAD_STORE")
            if (uploadStore) {
                storeFile file(uploadStore)
                storePassword System.getenv("OLU_UPLOAD_PASSWORD")
                keyAlias "olu-upload"
                keyPassword System.getenv("OLU_UPLOAD_PASSWORD")
            }
        }`).replace(release, "release {\n            signingConfig signingConfigs.release");
  return mod;
});
