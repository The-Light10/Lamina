/** L'estensione che disegna la Dynamic Island e la schermata di blocco. */
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'LaminaLive',
  displayName: 'Lamina',
  bundleIdentifier: '.live',
  deploymentTarget: '16.4',
  frameworks: ['SwiftUI', 'WidgetKit', 'ActivityKit'],
};
