const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

const googleServices = 'com.google.gms:google-services:4.6.0';
const firebaseDependencies = `    implementation platform('com.google.firebase:firebase-bom:35.3.0')
    implementation 'com.google.firebase:firebase-analytics'`;

// Expo copies google-services.json and applies the plugin. Pin its version and
// add the app's Analytics dependencies to every generated Android project.
module.exports = function withFirebaseAndroid(config) {
  config = withProjectBuildGradle(config, (mod) => {
    const existing = /com\.google\.gms:google-services:[\w.\-]+/;
    const contents = mod.modResults.contents;
    if (existing.test(contents)) {
      mod.modResults.contents = contents.replace(existing, googleServices);
    } else {
      const buildscriptDependencies = /(buildscript\s*\{[\s\S]*?\bdependencies\s*\{)/;
      if (!buildscriptDependencies.test(contents)) throw new Error('Could not find Android buildscript dependencies for Firebase.');
      mod.modResults.contents = contents.replace(buildscriptDependencies, `$1\n        classpath('${googleServices}')`);
    }
    return mod;
  });

  return withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('com.google.firebase:firebase-bom:35.3.0')) {
      const dependencies = /^dependencies\s*\{/m;
      if (!dependencies.test(mod.modResults.contents)) throw new Error('Could not find Android app dependencies for Firebase.');
      mod.modResults.contents = mod.modResults.contents.replace(dependencies, `$&\n${firebaseDependencies}`);
    }
    return mod;
  });
};
