process.env.DATABASE_URL='postgresql://postgres@127.0.0.1:55441/postgres?connection_limit=1&connect_timeout=8&sslmode=disable'
process.env.TENDERIQ_API_TEST='1'
process.env.STORAGE_DIR='storage/api-test'
await import('./local-db.mjs')
try{
await import('../backend/dist/seed.js')
await import('../tests/auth.mjs')
process.exit(0)
}catch(e){console.error(e.message);process.exit(1)}
