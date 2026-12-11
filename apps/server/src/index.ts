import { createHospitalServer } from './app';

const PORT = Number(process.env.PORT || 3001);

async function main() {
  const { httpServer } = await createHospitalServer();
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[hospital-server] listening on http://0.0.0.0:${PORT}`);
  });
}

main().catch((err) => {
  console.error('[hospital-server] fatal startup error:', err);
  process.exit(1);
});
