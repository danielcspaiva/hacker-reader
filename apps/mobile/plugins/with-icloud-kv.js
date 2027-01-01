// Adds the iCloud key-value storage entitlement that modules/icloud-kv needs
// (NSUbiquitousKeyValueStore). The App ID must also have the iCloud capability
// with "Key-value storage" enabled in the Apple Developer portal, and its App Store
// profile regenerated after that. EAS does not enable the capability from this
// entitlement and switches it off when it syncs capabilities, so build with
// EXPO_NO_CAPABILITY_SYNC=1 set in the local shell (not in eas.json).
const { withEntitlementsPlist } = require("expo/config-plugins");

const KVSTORE_ENTITLEMENT = "com.apple.developer.ubiquity-kvstore-identifier";

module.exports = function withICloudKV(config) {
  return withEntitlementsPlist(config, (mod) => {
    mod.modResults[KVSTORE_ENTITLEMENT] =
      "$(TeamIdentifierPrefix)$(CFBundleIdentifier)";
    return mod;
  });
};
