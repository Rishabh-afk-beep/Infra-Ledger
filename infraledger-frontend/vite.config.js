import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined

          if (id.includes('recharts')) return 'vendor-recharts'
          if (id.includes('firebase')) return 'vendor-firebase'
          if (id.includes('react-router')) return 'vendor-router'
          if (id.includes('axios')) return 'vendor-axios'
          if (id.includes('react-hot-toast')) return 'vendor-toast'
          if (id.includes('framer-motion')) return 'vendor-motion'
          if (id.includes('lucide-react')) return 'vendor-icons'
          if (id.includes('react') || id.includes('scheduler')) return 'vendor-react'

          return 'vendor-misc'
        },
      },
    },
  },
})
