const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const gradleLimits = {
  'org.gradle.jvmargs': '-Xmx3072m -XX:MaxMetaspaceSize=512m',
  'org.gradle.workers.max': '2',
};

const kotlinMetadataOption = '-Xskip-metadata-version-check';

module.exports = function withAndroidBuildFixes(config) {
  config = withGradleProperties(config, (mod) => {
    for (const [key, value] of Object.entries(gradleLimits)) {
      const index = mod.modResults.findIndex((item) => item.type === 'property' && item.key === key);
      const property = { type: 'property', key, value };
      if (index === -1) mod.modResults.push(property);
      else mod.modResults[index] = property;
    }
    return mod;
  });

  return withAppBuildGradle(config, (mod) => {
    // Keep the Kotlin metadata setting when Expo regenerates the Android project.
    if (!mod.modResults.contents.includes(kotlinMetadataOption)) {
      mod.modResults.contents += `
tasks.withType(org.jetbrains.kotlin.gradle.tasks.KotlinCompile).configureEach {
    compilerOptions {
        freeCompilerArgs.add("${kotlinMetadataOption}")
    }
}
`;
    }
    if (!mod.modResults.contents.includes('CMAKE_OBJECT_PATH_MAX')) {
      mod.modResults.contents += `
// Use hashed CMake object paths with the Windows Android toolchain.
if (System.getProperty("os.name").startsWith("Windows")) {
    android.defaultConfig.externalNativeBuild.cmake.arguments "-DCMAKE_OBJECT_PATH_MAX=245"
}
`;
    }
    return mod;
  });
};
