import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MainScreen } from './src/MainScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <MainScreen />
    </SafeAreaProvider>
  );
}
