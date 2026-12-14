// Extends app.json. Lets EAS builds take the Firebase native config files from EAS file
// environment variables (GOOGLE_SERVICES_JSON / GOOGLE_SERVICE_INFO_PLIST) because the files
// are no longer committed. Local builds keep using the files in the project root.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? config.android?.googleServicesFile,
  },
  ios: {
    ...config.ios,
    googleServicesFile: process.env.GOOGLE_SERVICE_INFO_PLIST ?? config.ios?.googleServicesFile,
  },
});
