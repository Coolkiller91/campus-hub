import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.campushub.app',
  appName: '校园管家',
  webDir: 'dist',
  // 演示阶段后端走局域网 HTTP，页面用 http 加载避免混合内容拦截
  server: {
    androidScheme: 'http',
  },
  backgroundColor: '#0a0d12',
  android: {
    backgroundColor: '#0a0d12',
  },
  ios: {
    backgroundColor: '#0a0d12',
  },
}

export default config
