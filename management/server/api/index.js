// Vercel serverless entry: builds the Nest app once per warm instance and hands every request to its Express adapter.
// Build first (`npm run build`, Vercel runs it via the "vercel-build" script), then this file loads dist/.
const { createApp } = require('../dist/app.factory');

let ready = null;
function getServer() {
  if (!ready) {
    ready = createApp()
      .then(async (app) => {
        await app.init();
        return app.getHttpAdapter().getInstance();
      })
      .catch((err) => {
        ready = null;
        throw err;
      });
  }
  return ready;
}

module.exports = async (req, res) => {
  const server = await getServer();
  return server(req, res);
};
