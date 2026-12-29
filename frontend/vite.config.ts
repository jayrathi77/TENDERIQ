import {defineConfig,loadEnv} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {fileURLToPath} from 'node:url'
export default defineConfig(({mode})=>({plugins:[react(),tailwind()],resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},server:{proxy:{'/api':loadEnv(mode,'.','').API_TARGET||'http://localhost:4000'}}}))
