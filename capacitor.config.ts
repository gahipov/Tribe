import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tribe.fitness',       // must match Apple/Google exactly
  appName: 'Tribe',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: '#b3261e',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      iosSpinnerStyle: 'small',
      spinnerColor: '#ffd23f',
    },
    PushNotifications: {
      presentationOptions: ["alert", "sound"], // also while the app is open
    },
    StatusBar: {
      style: 'LIGHT', // dark text, for the light background
      backgroundColor: '#f4efe6',
    },
  },
};

export default config;
