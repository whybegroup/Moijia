const { withPodfile } = require('expo/config-plugins');

/** Static frameworks need module maps for Google/Firebase ObjC pods. */
function withIosModularHeaders(config) {
  return withPodfile(config, (config) => {
    let contents = config.modResults.contents;
    if (!contents.includes('use_modular_headers!')) {
      if (contents.includes('prepare_react_native_project!')) {
        contents = contents.replace(
          'prepare_react_native_project!',
          'prepare_react_native_project!\nuse_modular_headers!',
        );
      } else {
        contents = `use_modular_headers!\n${contents}`;
      }
    }
    if (!contents.includes("IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'")) {
      const deploymentTargetFix = `
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |config|
        deployment_target = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if deployment_target.nil? || deployment_target.to_f < 15.0
          config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.1'
        end
      end
    end
`;
      contents = contents.replace(
        /(react_native_post_install\(\s*installer,[\s\S]*?\)\s*)\n/,
        `$1\n${deploymentTargetFix}`,
      );
    }
    config.modResults.contents = contents;
    return config;
  });
}

module.exports = withIosModularHeaders;
